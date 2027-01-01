import { area } from '@turf/area';
import { lineString, polygon } from '@turf/helpers';
import { kinks } from '@turf/kinks';
import { length } from '@turf/length';
import { envolver } from './geo-math';
import { entero } from './geo-textos';
import type { Coordenada } from './geo.models';

export function cerrarAnillo(vertices: readonly Coordenada[]): Coordenada[] {
  const [primero] = vertices;
  const ultimo = vertices[vertices.length - 1];
  return primero && (primero[0] !== ultimo[0] || primero[1] !== ultimo[1]) ? [...vertices, primero] : [...vertices];
}

/** Qué impide usar el contorno, o '' si sirve (al menos 3 esquinas y sin lados que se crucen). */
export function problemaPoligono(vertices: readonly Coordenada[]): string {
  if (vertices.length < 3) return 'Marca al menos 3 esquinas.';
  return kinks(polygon([cerrarAnillo(vertices)])).features.length ? 'Los lados se cruzan: deshaz la última esquina.' : '';
}

export function centroDe(anillo: readonly Coordenada[]): Coordenada {
  const vertices = anillo.slice(0, -1);
  return [vertices.reduce((suma, [lng]) => suma + lng, 0) / vertices.length, vertices.reduce((suma, [, lat]) => suma + lat, 0) / vertices.length];
}

/**
 * Lleva el anillo a longitudes en [-180, 180] para guardarlo en la API. Se desplaza entero (no vértice a vértice) para
 * no deformarlo; si aun así cruza el borde del mapa (180°) devuelve `null`.
 */
export function normalizarAnillo(anillo: readonly Coordenada[]): Coordenada[] | null {
  const desplazamiento = envolver(anillo[0][0]) - anillo[0][0];
  const movido = anillo.map(([lng, lat]) => [Number((lng + desplazamiento).toFixed(5)), Number(lat.toFixed(5))] as Coordenada);
  return movido.every(([lng]) => lng >= -180 && lng <= 180) ? movido : null;
}

export function medidasZona(anillo: readonly Coordenada[]): string {
  const km2 = area(polygon([anillo as Coordenada[]])) / 1_000_000;
  const contorno = length(lineString(anillo as Coordenada[]), { units: 'kilometers' });
  return `${entero.format(km2)} km², contorno de ${entero.format(contorno)} km`;
}
