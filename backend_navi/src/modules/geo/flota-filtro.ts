import { BadRequestException } from '@nestjs/common';

/** Encuadre del mapa en grados WGS84. `oeste > este` significa que cruza el antimeridiano (±180°). */
export interface Encuadre {
  oeste: number;
  sur: number;
  este: number;
  norte: number;
}

/** Lee `w,s,e,n` (ya validado en forma por el DTO) y comprueba rangos y orden. */
export function leerEncuadre(bbox: string): Encuadre {
  const [oeste, sur, este, norte] = bbox.split(',').map(Number);
  const lngValida = (v: number) => v >= -180 && v <= 180;
  if (!lngValida(oeste) || !lngValida(este) || sur < -90 || norte > 90 || sur > norte) {
    throw new BadRequestException('bbox fuera de rango: longitudes en [-180, 180], latitudes en [-90, 90] y sur ≤ norte.');
  }
  return { oeste, sur, este, norte };
}

export function dentroDelEncuadre(lng: number, lat: number, e: Encuadre): boolean {
  if (lat < e.sur || lat > e.norte) return false;
  return e.oeste <= e.este ? lng >= e.oeste && lng <= e.este : lng >= e.oeste || lng <= e.este;
}

/**
 * Filtra las posiciones en vivo de la flota (GEODATABASE.md §4.8): por encuadre y, con `desde`, solo las
 * actualizadas después (consulta incremental: el cliente pide «lo que cambió desde mi última lectura»).
 */
export function filtrarFlota<T extends Record<string, unknown>>(
  posiciones: T[],
  filtro: { bbox?: string; desde?: string },
): T[] {
  const encuadre = filtro.bbox ? leerEncuadre(filtro.bbox) : null;
  const desde = filtro.desde ? Date.parse(filtro.desde) : null;
  return posiciones.filter((posicion) => {
    if (encuadre) {
      const { lng, lat } = posicion;
      if (typeof lng !== 'number' || typeof lat !== 'number' || !dentroDelEncuadre(lng, lat, encuadre)) return false;
    }
    if (desde !== null) {
      const actualizado = typeof posicion['actualizado'] === 'string' ? Date.parse(posicion['actualizado']) : NaN;
      if (!(actualizado > desde)) return false;
    }
    return true;
  });
}
