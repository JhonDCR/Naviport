import { bearing } from '@turf/bearing';
import { circle } from '@turf/circle';
import { distance } from '@turf/distance';
import type { Feature, Polygon } from 'geojson';
import type { Coordenada } from './geo.models';

// El cálculo de trayectos vive en shared/ para que la app móvil no dependa de la web; aquí se reexporta.
export { alinear, desenvolver, envolver, largoKm, posicionEn, tramos } from '../../../shared/geo/rutas-maritimas';

const kmPorMillaNautica = 1.852;
const km = { units: 'kilometers' as const };

export const distanciaKm = (a: Coordenada, b: Coordenada): number => distance(a, b, km);
export const rumboEntre = (a: Coordenada, b: Coordenada): number => (bearing(a, b) + 360) % 360;
export const kmAMillas = (valor: number): number => valor / kmPorMillaNautica;
export const nudosAKmh = (nudos: number): number => nudos * kmPorMillaNautica;

export function poligonoGeocerca(centro: Coordenada, radioKm: number): Feature<Polygon> {
  return circle(centro, radioKm, { steps: 72, units: 'kilometers' });
}

/**
 * Lleva una ruta a la vuelta del mundo que deja América a la derecha y Asia a la izquierda, para que todas queden en la
 * misma vista sin cortarse en el borde del mapa.
 */
export function alMismoMundo(ruta: readonly Coordenada[]): Coordenada[] {
  const centro = ruta.reduce((suma, [lng]) => suma + lng, 0) / Math.max(1, ruta.length);
  const vueltas = Math.floor((centro + 260) / 360) * 360;
  return ruta.map(([lng, lat]) => [lng - vueltas, lat]);
}
