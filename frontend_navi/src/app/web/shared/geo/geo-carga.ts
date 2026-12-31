import type { Feature, FeatureCollection, Point } from 'geojson';
import { desplazar } from './geo-math';
import type { Coordenada } from './geo.models';

/**
 * Simulación de carga: cientos o miles de buques virtuales que viven solo en memoria y se dibujan como una única
 * fuente GeoJSON (capa `circle` de MapLibre, sin un marcador HTML por buque). La posición se interpola sobre rutas
 * precalculadas, sin llamar a Turf en cada paso, para no saturar la CPU.
 */
export const nivelesCarga = {
  normal: { etiqueta: 'Normal', corta: 'Normal', buques: 0 },
  alta: { etiqueta: 'Alta densidad', corta: 'Alta · 300', buques: 300 },
  estres: { etiqueta: 'Estrés masivo', corta: 'Estrés · 1.500', buques: 1500 },
} as const;
export type NivelCarga = keyof typeof nivelesCarga;

export interface RutaPrecalculada {
  puntos: readonly Coordenada[];
  /** Km acumulados hasta cada vértice. */
  acumulado: readonly number[];
  totalKm: number;
}

export interface BuqueVirtual {
  id: number;
  ruta: number;
  km: number;
  velocidadKmh: number;
  /** Separación lateral del eje de la ruta: forma un corredor en vez de una fila india. */
  carrilKm: number;
  sentido: 1 | -1;
}

const radioTierraKm = 6371.0088;

function haversineKm([lng1, lat1]: Coordenada, [lng2, lat2]: Coordenada): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * radioTierraKm * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function precalcularRuta(puntos: readonly Coordenada[]): RutaPrecalculada {
  const acumulado = [0];
  for (let i = 1; i < puntos.length; i++) acumulado.push(acumulado[i - 1] + haversineKm(puntos[i - 1], puntos[i]));
  return { puntos, acumulado, totalKm: acumulado[acumulado.length - 1] };
}

/** Posición y rumbo aproximados a `km` del inicio: interpolación lineal dentro del tramo (búsqueda binaria). */
export function posicionRapida(ruta: RutaPrecalculada, km: number): { coord: Coordenada; rumbo: number } {
  const { puntos, acumulado, totalKm } = ruta;
  const objetivo = Math.min(Math.max(km, 0), totalKm);
  let bajo = 0;
  let alto = acumulado.length - 1;
  while (alto - bajo > 1) {
    const medio = (bajo + alto) >> 1;
    if (acumulado[medio] <= objetivo) bajo = medio; else alto = medio;
  }
  const [a, b] = [puntos[bajo], puntos[alto]];
  const tramo = acumulado[alto] - acumulado[bajo] || 1;
  const t = (objetivo - acumulado[bajo]) / tramo;
  const coord: Coordenada = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const rumbo = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360;
  return { coord, rumbo };
}

/** Generador pseudoaleatorio con semilla (mulberry32): la misma carga se ve igual en cada demostración. */
function aleatorio(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generarFlotaVirtual(cantidad: number, rutas: readonly RutaPrecalculada[], semilla = 2026): BuqueVirtual[] {
  const utiles = rutas.map((ruta, indice) => ({ ruta, indice })).filter(({ ruta }) => ruta.totalKm > 50);
  if (!utiles.length) return [];
  const azar = aleatorio(semilla);
  return Array.from({ length: cantidad }, (_, id) => {
    const { ruta, indice } = utiles[Math.floor(azar() * utiles.length)];
    return {
      id, ruta: indice, km: azar() * ruta.totalKm,
      velocidadKmh: (12 + azar() * 12) * 1.852,
      carrilKm: (azar() - 0.5) * 260,
      sentido: azar() < 0.5 ? 1 : -1,
    };
  });
}

/** Avanza `horas` simuladas; al llegar a un extremo el buque da la vuelta (ida y vuelta por el corredor). */
export function avanzarFlota(buques: BuqueVirtual[], rutas: readonly RutaPrecalculada[], horas: number): void {
  for (const buque of buques) {
    const total = rutas[buque.ruta].totalKm;
    buque.km += buque.velocidadKmh * horas * buque.sentido;
    if (buque.km >= total) { buque.km = total; buque.sentido = -1; }
    if (buque.km <= 0) { buque.km = 0; buque.sentido = 1; }
  }
}

export function flotaVirtualGeoJson(buques: readonly BuqueVirtual[], rutas: readonly RutaPrecalculada[]): FeatureCollection<Point, { id: number; nudos: number }> {
  const rasgos: Feature<Point, { id: number; nudos: number }>[] = new Array(buques.length);
  for (let i = 0; i < buques.length; i++) {
    const buque = buques[i];
    const { coord, rumbo } = posicionRapida(rutas[buque.ruta], buque.km);
    rasgos[i] = {
      type: 'Feature',
      properties: { id: buque.id, nudos: Math.round(buque.velocidadKmh / 1.852) },
      geometry: { type: 'Point', coordinates: desplazar(coord, (rumbo + 90) % 360, buque.carrilKm) },
    };
  }
  return { type: 'FeatureCollection', features: rasgos };
}
