import { circle } from '@turf/circle';
import { distance } from '@turf/distance';
import { greatCircle } from '@turf/great-circle';
import { lineString, point } from '@turf/helpers';
import { pointToLineDistance } from '@turf/point-to-line-distance';
import type { Feature, Polygon } from 'geojson';
import type { Coordenada } from './geo.models';
import { alinear, desenvolver, normalizar, rutaDeReferencia } from '../../../shared/geo/rutas-maritimas';

// El cálculo de trayectos vive en shared/ para que la app móvil no dependa de la web; aquí se reexporta.
export { alinear, desenvolver, envolver, largoKm, posicionEn, recorridoDesdePosicion, rutaDeReferencia, tramoEntre, tramos } from '../../../shared/geo/rutas-maritimas';

const kmPorMillaNautica = 1.852;
const km = { units: 'kilometers' as const };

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
  if (radioKm <= 0) return false;
  // Descarte barato y exacto: la distancia sobre la esfera nunca es menor que la diferencia de latitud
  // (1° ≈ 111,19 km; se usa 111,19 para quedar siempre del lado seguro). Evita la fórmula completa para casi
  // todos los buques en cada paso de la simulación.
  if (Math.abs(posicion[1] - centro[1]) * 111.19 > radioKm) return false;
  return distance(posicion, centro, km) <= radioKm;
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
