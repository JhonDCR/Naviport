import { area } from '@turf/area';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { centroid } from '@turf/centroid';
import { circle } from '@turf/circle';
import { lineString, point, polygon } from '@turf/helpers';
import { kinks } from '@turf/kinks';
import { length } from '@turf/length';
import { distanciaKm, envolver } from './geo-math';
import type { Coordenada } from './geo.models';

/** Figuras de la herramienta de dibujo: las regulares se trazan con centro + radio; el polígono, vértice a vértice. */
export const tiposFigura = ['circulo', 'triangulo', 'pentagono', 'poligono'] as const;
export type TipoFigura = typeof tiposFigura[number];
export type TipoRegular = Exclude<TipoFigura, 'poligono'>;

export const etiquetasFigura: Record<TipoFigura, string> = {
  circulo: 'Círculo',
  triangulo: 'Triángulo',
  pentagono: 'Pentágono',
  poligono: 'Polígono',
};

/** Vértices de cada figura regular (el círculo es un polígono de 64 lados, suficiente a cualquier zoom). */
const lados: Record<TipoRegular, number> = { circulo: 64, triangulo: 3, pentagono: 5 };

export interface Figura {
  id: string;
  tipo: TipoFigura;
  nombre: string;
  /** Anillo cerrado [lng, lat] (el primer vértice se repite al final). */
  anillo: Coordenada[];
  centro: Coordenada;
  /** Solo en figuras regulares: radio del círculo circunscrito. */
  radioKm: number | null;
  areaKm2: number;
  perimetroKm: number;
}

/** Figura regular inscrita en un círculo; el primer vértice apunta al norte para que el triángulo quede «de pie». */
export function anilloRegular(tipo: TipoRegular, centro: Coordenada, radioKm: number): Coordenada[] {
  const anillo = circle(centro, Math.max(radioKm, 0.01), { steps: lados[tipo], units: 'kilometers' }).geometry.coordinates[0] as Coordenada[];
  return tipo === 'circulo' ? anillo : rotarAlNorte(anillo, centro);
}

/** Turf empieza en el sur; giramos el orden de vértices para empezar en el más al norte (misma figura, orientación estable). */
function rotarAlNorte(anillo: Coordenada[], centro: Coordenada): Coordenada[] {
  const abiertos = anillo.slice(0, -1);
  let inicio = 0;
  abiertos.forEach(([, lat], indice) => { if (lat - centro[1] > abiertos[inicio][1] - centro[1]) inicio = indice; });
  const ordenados = [...abiertos.slice(inicio), ...abiertos.slice(0, inicio)];
  return [...ordenados, ordenados[0]];
}

/** Punto bajo la figura (centro horizontal, borde sur): la etiqueta cuelga ahí y no tapa el trazo. */
export function anclaEtiqueta(anillo: readonly Coordenada[]): Coordenada {
  let oeste = Infinity, este = -Infinity, sur = Infinity;
  for (const [lng, lat] of anillo) {
    oeste = Math.min(oeste, lng);
    este = Math.max(este, lng);
    sur = Math.min(sur, lat);
  }
  return [(oeste + este) / 2, sur];
}

export function cerrarAnillo(vertices: readonly Coordenada[]): Coordenada[] {
  const [primero] = vertices;
  const ultimo = vertices[vertices.length - 1];
  return primero && (primero[0] !== ultimo[0] || primero[1] !== ultimo[1]) ? [...vertices, primero] : [...vertices];
}

/** Mensaje de error del polígono libre, o '' si es válido (al menos 3 vértices y sin lados que se crucen). */
export function problemaPoligono(vertices: readonly Coordenada[]): string {
  if (vertices.length < 3) return 'Marca al menos 3 vértices.';
  const cruces = kinks(polygon([cerrarAnillo(vertices)])).features.length;
  return cruces ? 'Los lados del polígono se cruzan: deshaz el último vértice o vuelve a dibujarlo.' : '';
}

export function medirAnillo(anillo: readonly Coordenada[]): { areaKm2: number; perimetroKm: number; centro: Coordenada } {
  const figura = polygon([anillo as Coordenada[]]);
  return {
    areaKm2: area(figura) / 1_000_000,
    perimetroKm: length(lineString(anillo as Coordenada[]), { units: 'kilometers' }),
    centro: centroid(figura).geometry.coordinates as Coordenada,
  };
}

export function crearFigura(tipo: TipoFigura, anillo: Coordenada[], numero: number, radioKm: number | null = null): Figura {
  const { areaKm2, perimetroKm, centro } = medirAnillo(anillo);
  return {
    id: `figura-${Date.now().toString(36)}-${numero}`,
    tipo, nombre: `${etiquetasFigura[tipo]} ${numero}`, anillo, centro, radioKm, areaKm2, perimetroKm,
  };
}

/**
 * Lleva el anillo a longitudes en [-180, 180] para guardarlo en la API. Se desplaza entero (no vértice a vértice) para
 * no deformarlo; si aun así cruza el antimeridiano devuelve `null`.
 */
export function normalizarAnillo(anillo: readonly Coordenada[]): Coordenada[] | null {
  const desplazamiento = envolver(anillo[0][0]) - anillo[0][0];
  const movido = anillo.map(([lng, lat]) => [Number((lng + desplazamiento).toFixed(5)), Number(lat.toFixed(5))] as Coordenada);
  return movido.every(([lng]) => lng >= -180 && lng <= 180) ? movido : null;
}

/** ¿La posición cae dentro de la zona? Prueba también la copia del mundo de la posición (rutas con longitud desenvuelta). */
export function dentroDeZona(anillo: readonly Coordenada[], [lng, lat]: Coordenada): boolean {
  const { zona, minLat, maxLat } = zonaIndexada(anillo);
  if (lat < minLat || lat > maxLat) return false;
  return booleanPointInPolygon(point([envolver(lng), lat]), zona) || booleanPointInPolygon(point([lng, lat]), zona);
}

/**
 * El polígono y su rango de latitud se calculan una vez por anillo (por identidad): la simulación evalúa cada
 * zona para cada buque en cada paso. Los anillos son inmutables; editar una zona crea otro arreglo.
 */
const zonasIndexadas = new WeakMap<readonly Coordenada[], { zona: ReturnType<typeof polygon>; minLat: number; maxLat: number }>();

function zonaIndexada(anillo: readonly Coordenada[]) {
  let guardada = zonasIndexadas.get(anillo);
  if (!guardada) {
    const lats = anillo.map(([, y]) => y);
    guardada = { zona: polygon([anillo as Coordenada[]]), minLat: Math.min(...lats), maxLat: Math.max(...lats) };
    zonasIndexadas.set(anillo, guardada);
  }
  return guardada;
}

/** Distancias de una medición: tramo a tramo, acumulada en cada vértice y total. */
export function tramosMedicion(puntos: readonly Coordenada[]): { parcialesKm: number[]; acumuladoKm: number[]; totalKm: number } {
  const parcialesKm: number[] = [];
  const acumuladoKm = [0];
  for (let i = 1; i < puntos.length; i++) {
    const tramo = distanciaKm(puntos[i - 1], puntos[i]);
    parcialesKm.push(tramo);
    acumuladoKm.push(acumuladoKm[i - 1] + tramo);
  }
  return { parcialesKm, acumuladoKm, totalKm: acumuladoKm[acumuladoKm.length - 1] };
}

const numero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

export function formatoArea(km2: number): string {
  return `${km2 >= 100 ? numero.format(km2) : decimal.format(km2)} km²`;
}

export function formatoKm(km: number): string {
  return `${km >= 100 ? numero.format(km) : decimal.format(km)} km`;
}
