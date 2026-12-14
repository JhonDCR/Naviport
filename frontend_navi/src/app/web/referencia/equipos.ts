/**
 * Catálogo público de contenedores, con medidas en milímetros tomadas de las fichas técnicas de Hapag-Lloyd.
 * Lo usan la página de contenedores y la calculadora de la guía para preparar la carga.
 */
export const equipmentSource = 'https://www.hapag-lloyd.com/en/services-information/cargo-fleet/container/';

export type Family = 'Seco' | 'Refrigerado' | 'Especial';
/** Por dónde entra la carga: puerta trasera, techo abierto o plataforma sin paredes. */
export type Access = 'puerta' | 'techo' | 'plataforma';

export interface Equipment {
  id: string;
  family: Family;
  title: string;
  feet: 20 | 40;
  access: Access;
  /** Largo, ancho y alto interiores (en la plataforma, solo largo y ancho). */
  interior: readonly [number, number, number?];
  /** Ancho y alto de la puerta; null cuando no hay puerta que limite. */
  door: readonly [number, number] | null;
  volume: number | null;
  use: string;
}

export const equipment: readonly Equipment[] = [
  { id: '20-standard', family: 'Seco', title: 'Estándar de 20 pies', feet: 20, access: 'puerta',
    interior: [5900, 2352, 2395], door: [2340, 2292], volume: 33.2, use: 'Bultos compactos, cajas y palés.' },
  { id: '40-standard', family: 'Seco', title: 'Estándar de 40 pies', feet: 40, access: 'puerta',
    interior: [12032, 2352, 2395], door: [2340, 2292], volume: 67.7, use: 'Mercancía seca que necesita más superficie.' },
  { id: '40-standard-high-cube', family: 'Seco', title: 'High Cube de 40 pies', feet: 40, access: 'puerta',
    interior: [12032, 2350, 2700], door: [2340, 2597], volume: 76.3, use: 'Cajas altas o piezas de gran volumen.' },
  { id: '40-reefer-high-cube', family: 'Refrigerado', title: 'Reefer de 40 pies', feet: 40, access: 'puerta',
    interior: [11599, 2290, 2425], door: [2290, 2557], volume: 67.7, use: 'Carga que requiere control de temperatura.' },
  { id: '20-open-top', family: 'Especial', title: 'Open Top de 20 pies', feet: 20, access: 'techo',
    interior: [5895, 2350, 2340], door: [2338, 2280], volume: 32.5, use: 'Piezas que se cargan por el techo con grúa.' },
  { id: '20-flatrack', family: 'Especial', title: 'Flat Rack de 20 pies', feet: 20, access: 'plataforma',
    interior: [5638, 2438], door: null, volume: null, use: 'Maquinaria o piezas sobredimensionadas.' },
];

/** Milímetros con separador de miles fino: 12032 → «12 032». */
export const mm = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export const measure = (values: readonly (number | undefined)[]): string =>
  values.filter((value): value is number => value !== undefined).map(mm).join(' × ');

export type FitResult = 'puerta' | 'techo' | 'plataforma' | 'puerta-chica' | 'no-cabe';

/**
 * Comprueba si una pieza (largo, ancho y alto en mm) entra en el equipo. La pieza puede girarse sobre el piso:
 * entra por su lado horizontal más corto. Es una referencia: el operador confirma pesos y amarre.
 */
export function fit(item: Equipment, piece: readonly [number, number, number]): FitResult {
  const [length, width, height] = piece;
  const short = Math.min(length, width);
  const long = Math.max(length, width);
  const [inLength, inWidth, inHeight] = item.interior;
  if (item.access === 'plataforma') return long <= inLength && short <= inWidth ? 'plataforma' : 'no-cabe';
  const inside = long <= inLength && short <= inWidth && height <= (inHeight ?? Infinity);
  if (!inside) return 'no-cabe';
  const [doorWidth, doorHeight] = item.door ?? [Infinity, Infinity];
  if (short <= doorWidth && height <= doorHeight) return 'puerta';
  return item.access === 'techo' ? 'techo' : 'puerta-chica';
}
