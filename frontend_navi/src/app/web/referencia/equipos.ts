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
  /** Carga máxima en kilos según la ficha (el equipo real puede variar). */
  payload: number;
  use: string;
  /** Ejemplos concretos de lo que suele viajar en él. */
  examples: string;
}

export const equipment: readonly Equipment[] = [
  { id: '20-standard', family: 'Seco', title: 'Estándar de 20 pies', feet: 20, access: 'puerta',
    interior: [5900, 2352, 2395], door: [2340, 2292], volume: 33.2, use: 'Bultos compactos, cajas y palés.', payload: 28130,
    examples: 'Repuestos, cerámica, alimentos envasados y otra carga pesada que llena poco.' },
  { id: '40-standard', family: 'Seco', title: 'Estándar de 40 pies', feet: 40, access: 'puerta',
    interior: [12032, 2352, 2395], door: [2340, 2292], volume: 67.7, use: 'Mercancía seca que necesita más superficie.', payload: 28750,
    examples: 'Muebles, textiles, electrodomésticos y cartón.' },
  { id: '40-standard-high-cube', family: 'Seco', title: 'High Cube de 40 pies', feet: 40, access: 'puerta',
    interior: [12032, 2350, 2700], door: [2340, 2597], volume: 76.3, use: 'Cajas altas o piezas de gran volumen.', payload: 28600,
    examples: 'Cajas apiladas altas, colchones y maquinaria embalada.' },
  { id: '40-reefer-high-cube', family: 'Refrigerado', title: 'Reefer de 40 pies', feet: 40, access: 'puerta',
    interior: [11599, 2290, 2425], door: [2290, 2557], volume: 67.7, use: 'Carga que requiere control de temperatura.', payload: 29580,
    examples: 'Fruta, carne, lácteos y medicinas que no pueden perder frío.' },
  { id: '20-open-top', family: 'Especial', title: 'Open Top de 20 pies', feet: 20, access: 'techo',
    interior: [5895, 2350, 2340], door: [2338, 2280], volume: 32.5, use: 'Piezas que se cargan por el techo con grúa.', payload: 30050,
    examples: 'Bobinas, mármol y máquinas altas que entran con grúa.' },
  { id: '20-flatrack', family: 'Especial', title: 'Flat Rack de 20 pies', feet: 20, access: 'plataforma',
    interior: [5638, 2438], door: null, volume: null, use: 'Maquinaria o piezas sobredimensionadas.', payload: 42100,
    examples: 'Tractores, transformadores y piezas más anchas que un contenedor.' },
];

/** Milímetros con separador de miles fino: 12032 → «12 032». */
export const mm = (value: number): string => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export const measure = (values: readonly (number | undefined)[]): string =>
  values.filter((value): value is number => value !== undefined).map(mm).join(' × ');

/** Número como se escribe en Ecuador: coma decimal y punto de miles. */
export const numero = (valor: number, decimales = 1): string =>
  valor.toLocaleString('es-EC', { maximumFractionDigits: decimales });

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

export interface Pedido { largo: number; ancho: number; alto: number; piezas: number; kilos: number }
export interface OpcionEspacio { item: Equipment; unidades: number; usoVolumen: number; usoPeso: number }

/** Entre cajas siempre queda aire: se cuenta con el 85 % del volumen de la ficha. */
export const VOLUMEN_UTIL = 0.85;

/** Volumen y peso de un pedido (medidas en cm, kilos por pieza) y cuántos equipos secos hacen falta de cada tipo. */
export function espacioPara(pedido: Pedido): { metros: number; kilos: number; opciones: OpcionEspacio[] } {
  const metros = (pedido.largo * pedido.ancho * pedido.alto * pedido.piezas) / 1_000_000;
  const kilos = pedido.piezas * pedido.kilos;
  const pieza = [pedido.largo * 10, pedido.ancho * 10, pedido.alto * 10] as const;
  const opciones = equipment
    .filter((item) => item.family === 'Seco' && fit(item, pieza) === 'puerta')
    .map((item) => {
      const util = (item.volume ?? 0) * VOLUMEN_UTIL;
      const unidades = Math.max(1, Math.ceil(metros / util), Math.ceil(kilos / item.payload));
      return { item, unidades, usoVolumen: metros / (util * unidades), usoPeso: kilos / (item.payload * unidades) };
    });
  return { metros, kilos, opciones };
}
