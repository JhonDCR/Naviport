import { bearing } from '@turf/bearing';
import { destination } from '@turf/destination';
import { distance } from '@turf/distance';
import { lineString, point } from '@turf/helpers';
import { nearestPointOnLine } from '@turf/nearest-point-on-line';
import type { Coordenada } from './coordenadas';

/**
 * Cálculo de rutas marítimas común a la web (Geovisor) y a la app móvil (mapa del detalle de envío).
 * Funciones puras sobre coordenadas [lng, lat]; no conocen la interfaz ni la API.
 */
export type { Coordenada } from './coordenadas';

const km = { units: 'kilometers' as const };

/** Rutas de referencia [lng, lat]. Shanghái → Guayaquil por el Pacífico; Miami → Guayaquil por el Paso de los Vientos y Panamá. */
export const rutasReferencia: Record<'shanghai-guayaquil' | 'miami-guayaquil', { nombre: string; puntos: Coordenada[] }> = {
  'shanghai-guayaquil': {
    nombre: 'Transpacífica (Yangshan → Golfo de Guayaquil)',
    puntos: [
      [121.97, 30.62], [123.5, 30], [130, 28.5], [140, 25], [180, 12], [210, 5], [240, 0], [265, -2], [278, -3], [279.6, -2.9], [280.12, -2.25],
    ],
  },
  'miami-guayaquil': {
    nombre: 'Caribe y Canal de Panamá',
    puntos: [
      [-80.1, 25.76], [-79.9, 25.3], [-78.9, 23.9], [-75.8, 22.6], [-74.2, 20.3], [-75.5, 15.5], [-79.6, 9.6], [-79.92, 9.35],
      [-79.55, 8.9], [-79.4, 7.5], [-80.4, 3.0], [-81.2, -1.0], [-80.4, -2.6], [-79.88, -2.25],
    ],
  },
};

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

/** Minúsculas y sin tildes, para comparar nombres de puertos. */
export function normalizar(texto: string): string {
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
 * Índice de una ruta: kilómetros acumulados en cada vértice. Se calcula una vez por ruta y permite ubicar un
 * buque con una búsqueda binaria y una sola operación geodésica, en vez de recorrer y medir toda la línea en
 * cada paso de la simulación (antes: O(vértices) × buques × paso).
 *
 * Invariante: las rutas son inmutables. El índice se guarda por identidad del arreglo (`WeakMap`), así que
 * quien cambie una ruta debe crear otro arreglo, no mutar el existente.
 */
interface IndiceRuta {
  acumuladoKm: number[];
  totalKm: number;
}

const indices = new WeakMap<readonly Coordenada[], IndiceRuta>();

function indexar(ruta: readonly Coordenada[]): IndiceRuta {
  const guardado = indices.get(ruta);
  if (guardado) return guardado;
  const acumuladoKm = [0];
  for (let i = 1; i < ruta.length; i++) acumuladoKm.push(acumuladoKm[i - 1] + distance(ruta[i - 1], ruta[i], km));
  const indice = { acumuladoKm, totalKm: acumuladoKm[acumuladoKm.length - 1] ?? 0 };
  indices.set(ruta, indice);
  return indice;
}

/** Último vértice cuyo acumulado no supera `recorridoKm` (búsqueda binaria; la ruta tiene al menos 2 vértices). */
function tramoDe(indice: IndiceRuta, recorridoKm: number): number {
  let bajo = 0;
  let alto = indice.acumuladoKm.length - 1;
  while (alto - bajo > 1) {
    const medio = (bajo + alto) >> 1;
    if (indice.acumuladoKm[medio] <= recorridoKm) bajo = medio;
    else alto = medio;
  }
  return bajo;
}

function coordenadaEn(ruta: readonly Coordenada[], indice: IndiceRuta, recorridoKm: number): { coord: Coordenada; tramo: number } {
  const actual = Math.min(Math.max(recorridoKm, 0), indice.totalKm);
  const tramo = tramoDe(indice, actual);
  const resto = actual - indice.acumuladoKm[tramo];
  if (resto <= 0 || tramo >= ruta.length - 1) return { coord: ruta[Math.min(tramo, ruta.length - 1)], tramo };
  const coord = destination(ruta[tramo], resto, bearing(ruta[tramo], ruta[tramo + 1]), km).geometry.coordinates as Coordenada;
  return { coord, tramo };
}

export function largoKm(ruta: readonly Coordenada[]): number {
  return ruta.length < 2 ? 0 : indexar(ruta).totalKm;
}

/** Posición y rumbo (0–360, desde el norte) a `recorridoKm` del inicio de la ruta. */
export function posicionEn(ruta: readonly Coordenada[], recorridoKm: number): { coord: Coordenada; rumbo: number } {
  if (ruta.length < 2) return { coord: ruta[0], rumbo: 0 };
  const indice = indexar(ruta);
  const { coord, tramo } = coordenadaEn(ruta, indice, recorridoKm);
  // El rumbo es el del tramo que se está navegando: no hace falta una segunda posición 1 km más adelante.
  return { coord, rumbo: (bearing(ruta[tramo], ruta[Math.min(tramo + 1, ruta.length - 1)]) + 360) % 360 };
}

/** Tramo ya navegado (estela) y tramo pendiente (ruta proyectada). Los vértices originales se reutilizan, no se recalculan. */
export function tramos(ruta: readonly Coordenada[], recorridoKm: number): { recorrido: Coordenada[]; proyectado: Coordenada[] } {
  if (ruta.length < 2) return { recorrido: [], proyectado: [] };
  const indice = indexar(ruta);
  const actual = Math.min(Math.max(recorridoKm, 0), indice.totalKm);
  const { coord, tramo } = coordenadaEn(ruta, indice, actual);
  const sobreVertice = actual - indice.acumuladoKm[tramo] <= 0;
  const recorrido = actual < 0.01 ? [] : [...ruta.slice(0, tramo + 1), ...(sobreVertice ? [] : [coord])];
  const proyectado = indice.totalKm - actual < 0.01 ? [] : [coord, ...ruta.slice(tramo + 1)];
  return { recorrido, proyectado };
}

/** Parte de la ruta entre dos distancias desde el inicio (p. ej. lo que avanzó la simulación desde la última posición real). */
export function tramoEntre(ruta: readonly Coordenada[], desdeKm: number, hastaKm: number): Coordenada[] {
  if (hastaKm - desdeKm < 0.01) return [];
  const hasta = tramos(ruta, hastaKm).recorrido;
  return hasta.length < 2 ? [] : tramos(hasta, desdeKm).proyectado;
}

/** Lleva la longitud de `punto` a la copia del mundo más cercana a la ruta, para medir contra longitudes desenvueltas. */
export function alinear(ruta: readonly Coordenada[], [lng, lat]: Coordenada): Coordenada {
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
