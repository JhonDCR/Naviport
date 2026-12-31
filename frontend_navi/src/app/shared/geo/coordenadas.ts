/**
 * Lectura y validación de coordenadas que vienen de la API; la usan la web y la app móvil.
 *
 * Contrato geográfico del cliente:
 * - CRS: WGS84 (EPSG:4326), orden GeoJSON `[lng, lat]`. Nunca `[lat, lng]`.
 * - Rangos: lng ∈ [-180, 180], lat ∈ [-90, 90]. Una coordenada fuera de rango se descarta, no se corrige:
 *   un dato corrupto dibujado en el mapa es peor que un buque sin posición.
 * - Excepción deliberada: las rutas transpacíficas usan longitudes «desenvueltas» (> 180) solo en memoria
 *   para no cortar la línea en el antimeridiano (ver `desenvolver`); lo que se envía a la API se envuelve.
 */
export type Coordenada = [number, number];

/** 6 decimales ≈ 11 cm: sobra para un buque y evita enviar ruido de coma flotante. */
const DECIMALES = 6;

export function coordenadaValida(lng: unknown, lat: unknown): boolean {
  return typeof lng === 'number' && typeof lat === 'number'
    && Number.isFinite(lng) && Number.isFinite(lat)
    && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90;
}

/**
 * `[lng, lat]` de un GeoJSON Point (`{ coordinates: [lng, lat] }`) o de la lista cruda; `null` si no es válida.
 * Acepta la forma que devuelven la API y Mongoose, que a veces añade un tercer valor (altitud) que se ignora.
 */
export function leerCoordenada(valor: unknown): Coordenada | null {
  const lista = Array.isArray(valor)
    ? valor
    : valor && typeof valor === 'object' ? (valor as { coordinates?: unknown }).coordinates : null;
  if (!Array.isArray(lista) || lista.length < 2) return null;
  const [lng, lat] = lista as unknown[];
  return coordenadaValida(lng, lat) ? [lng as number, lat as number] : null;
}

export function redondearCoordenada(valor: number): number {
  const factor = 10 ** DECIMALES;
  return Math.round(valor * factor) / factor;
}
