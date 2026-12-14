import { along } from '@turf/along';
import { bearing } from '@turf/bearing';
import { circle } from '@turf/circle';
import { distance } from '@turf/distance';
import { greatCircle } from '@turf/great-circle';
import { lineString, point } from '@turf/helpers';
import { length } from '@turf/length';
import { lineSliceAlong } from '@turf/line-slice-along';
import { nearestPointOnLine } from '@turf/nearest-point-on-line';
import { pointToLineDistance } from '@turf/point-to-line-distance';
import type { Feature, Polygon } from 'geojson';
import { rutasReferencia, type Coordenada } from './geo.models';

const kmPorMillaNautica = 1.852;
const km = { units: 'kilometers' as const };

/** Longitud en [-180, 180): lo que guarda la API y lo que se muestra al usuario. */
export function envolver(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

/** Ajusta cada longitud para que no salte más de 180° respecto a la anterior: la ruta cruza el antimeridiano sin cortarse. */
export function desenvolver(puntos: readonly Coordenada[]): Coordenada[] {
  const salida: Coordenada[] = [];
  for (const [lng, lat] of puntos) {
    const anterior = salida.at(-1);
    let ajustada = lng;
    if (anterior) {
      while (ajustada - anterior[0] > 180) ajustada -= 360;
      while (ajustada - anterior[0] < -180) ajustada += 360;
    }
    salida.push([ajustada, lat]);
  }
  return salida;
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/gu, '').toLowerCase();
}

function claveCiudad(nombre: string): 'shanghai' | 'miami' | 'guayaquil' | null {
  const texto = normalizar(nombre);
  if (texto.includes('shanghai') || texto.includes('yangshan')) return 'shanghai';
  if (texto.includes('miami')) return 'miami';
  if (texto.includes('guayaquil')) return 'guayaquil';
  return null;
}

/** Ruta de referencia para un par de puertos conocido (en cualquier sentido), reconocido solo por sus nombres. */
export function rutaDeReferencia(origen: string, destino: string): { puntos: Coordenada[]; nombre: string } | null {
  const par = [claveCiudad(origen), claveCiudad(destino)];
  for (const [clave, ruta] of Object.entries(rutasReferencia)) {
    const [desde, hasta] = clave.split('-');
    if (par[0] === desde && par[1] === hasta) return { puntos: desenvolver(ruta.puntos), nombre: ruta.nombre };
    if (par[0] === hasta && par[1] === desde) return { puntos: desenvolver([...ruta.puntos].reverse()), nombre: ruta.nombre };
  }
  return null;
}

/**
 * Ruta marítima entre dos puertos: la de referencia si el par es conocido (en cualquier sentido); si no, la ortodrómica,
 * que es la distancia más corta sobre la esfera.
 */
export function resolverRuta(origen: { nombre: string; lng: number; lat: number }, destino: { nombre: string; lng: number; lat: number }):
  { puntos: Coordenada[]; nombre: string } {
  const referencia = rutaDeReferencia(origen.nombre, destino.nombre);
  if (referencia) return referencia;
  if (distance([origen.lng, origen.lat], [destino.lng, destino.lat], km) < 1) {
    return { puntos: [[origen.lng, origen.lat], [origen.lng + 0.01, origen.lat]], nombre: 'Atraque' };
  }
  const desde: Coordenada = [origen.lng, origen.lat];
  const hasta: Coordenada = [destino.lng, destino.lat];
  const cuencas = [cuenca(origen), cuenca(destino)];
  if (cuencas.includes('caribe') && cuencas.includes('pacifico')) {
    // Entre el Caribe y el Pacífico americano se navega por el Canal de Panamá, no sobre el istmo.
    const canal = cuencas[0] === 'caribe' ? pasoCanal : [...pasoCanal].reverse();
    const lejanoOeste = (cuencas[0] === 'pacifico' ? origen : destino).lng < -84;
    const costa: Coordenada[] = lejanoOeste ? [[-86, 9]] : [];
    const paradas = cuencas[0] === 'caribe' ? [desde, ...canal, ...costa, hasta] : [desde, ...costa, ...canal, hasta];
    return { puntos: desenvolver(paradas.flatMap((parada, i) => i ? arco(paradas[i - 1], parada).slice(1) : [parada])), nombre: 'Vía Canal de Panamá' };
  }
  return { puntos: desenvolver(arco(desde, hasta)), nombre: 'Ortodrómica entre puertos' };
}

/** Esclusas de Agua Clara (Caribe) → Cocolí (Pacífico). */
const pasoCanal: Coordenada[] = [[-79.92, 9.6], [-79.92, 9.35], [-79.55, 8.9], [-79.4, 7.5]];

/** Cuenca de un puerto americano: decide si una ruta debe cruzar por el canal. */
function cuenca(puerto: { nombre: string; lng: number; lat: number }): 'caribe' | 'pacifico' | 'otra' {
  if (normalizar(puerto.nombre).includes('balboa')) return 'pacifico';
  if (puerto.lng < -60 && puerto.lng > -170 && (puerto.lng < -84 || puerto.lat < 8.5)) return puerto.lng > -100 || puerto.lat < 35 ? 'pacifico' : 'otra';
  if (puerto.lng > -90 && puerto.lng < -60 && puerto.lat >= 7) return 'caribe';
  return 'otra';
}

/** Arco ortodrómico entre dos puntos (la distancia más corta sobre la esfera). */
function arco(a: Coordenada, b: Coordenada): Coordenada[] {
  if (distance(a, b, km) < 5) return [a, b];
  const geometria = greatCircle(a, b, { npoints: Math.min(96, Math.max(8, Math.round(distance(a, b, km) / 150)) ) }).geometry;
  const puntos = geometria.type === 'LineString' ? geometria.coordinates : geometria.coordinates.flat();
  return desenvolver(puntos.map(([lng, lat]) => [lng, lat] as Coordenada));
}

export function largoKm(ruta: readonly Coordenada[]): number {
  return length(lineString(ruta as Coordenada[]), km);
}

/** Posición y rumbo (0–360, desde el norte) a `recorridoKm` del inicio de la ruta. */
export function posicionEn(ruta: readonly Coordenada[], recorridoKm: number): { coord: Coordenada; rumbo: number } {
  const linea = lineString(ruta as Coordenada[]);
  const total = length(linea, km);
  const actual = Math.min(Math.max(recorridoKm, 0), total);
  const desde = along(linea, Math.max(0, Math.min(actual, total - 1)), km);
  const hasta = along(linea, Math.min(total, Math.max(actual, 1) + 1), km);
  const coord = along(linea, actual, km).geometry.coordinates as Coordenada;
  return { coord, rumbo: (bearing(desde, hasta) + 360) % 360 };
}

/** Tramo ya navegado (estela) y tramo pendiente (ruta proyectada). */
export function tramos(ruta: readonly Coordenada[], recorridoKm: number): { recorrido: Coordenada[]; proyectado: Coordenada[] } {
  const linea = lineString(ruta as Coordenada[]);
  const total = length(linea, km);
  const actual = Math.min(Math.max(recorridoKm, 0), total);
  const corte = (desde: number, hasta: number) => hasta - desde < 0.01 ? [] : lineSliceAlong(linea, desde, hasta, km).geometry.coordinates as Coordenada[];
  return { recorrido: corte(0, actual), proyectado: corte(actual, total) };
}

/** Lleva la longitud de `punto` a la copia del mundo más cercana a la ruta, para medir contra longitudes desenvueltas. */
function alinear(ruta: readonly Coordenada[], [lng, lat]: Coordenada): Coordenada {
  const centro = ruta.reduce((suma, [x]) => suma + x, 0) / ruta.length;
  let ajustada = lng;
  while (ajustada - centro > 180) ajustada -= 360;
  while (ajustada - centro < -180) ajustada += 360;
  return [ajustada, lat];
}

/** Kilómetros recorridos sobre la ruta hasta el punto más cercano a una posición reportada. */
export function recorridoDesdePosicion(ruta: readonly Coordenada[], posicion: Coordenada): number {
  return nearestPointOnLine(lineString(ruta as Coordenada[]), point(alinear(ruta, posicion)), km).properties.totalDistance;
}

/** Distancia perpendicular de una posición a la ruta: más de unas decenas de km es un desvío. */
export function desvioKm(ruta: readonly Coordenada[], posicion: Coordenada): number {
  return pointToLineDistance(point(alinear(ruta, posicion)), lineString(ruta as Coordenada[]), km);
}

export function distanciaKm(a: Coordenada, b: Coordenada): number {
  return distance(a, b, km);
}

export function kmAMillas(valor: number): number {
  return valor / kmPorMillaNautica;
}

export function nudosAKmh(nudos: number): number {
  return nudos * kmPorMillaNautica;
}

/** Horas que faltan a la velocidad actual; `null` si el buque está detenido. */
export function etaHoras(restanteKm: number, nudos: number): number | null {
  if (restanteKm <= 0) return 0;
  return nudos > 0 ? restanteKm / nudosAKmh(nudos) : null;
}

/** ¿La posición está dentro del radio de la geocerca? */
export function dentroDeGeocerca(posicion: Coordenada, centro: Coordenada, radioKm: number): boolean {
  return radioKm > 0 && distance(posicion, centro, km) <= radioKm;
}

export function poligonoGeocerca(centro: Coordenada, radioKm: number): Feature<Polygon> {
  return circle(centro, radioKm, { steps: 72, units: 'kilometers' });
}

/** Desplaza una posición `km` hacia un rumbo: sirve para simular un desvío lateral. */
export function desplazar([lng, lat]: Coordenada, rumbo: number, distanciaLateralKm: number): Coordenada {
  const rad = (rumbo * Math.PI) / 180;
  const dLat = (distanciaLateralKm * Math.cos(rad)) / 111.32;
  const dLng = (distanciaLateralKm * Math.sin(rad)) / (111.32 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  return [lng + dLng, lat + dLat];
}
