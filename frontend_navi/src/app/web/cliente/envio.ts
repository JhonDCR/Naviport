import { formatDate, formatTime } from '../shared/ui/format';

/** Modelo y textos de un envío, compartidos por todas las pantallas del Cliente. */
export interface Viaje {
  id?: string | null;
  codigo: string;
  buque: string;
  origen: string;
  destino: string;
  estado: string;
}

export interface EnvioWeb {
  id: string;
  codigoContenedor: string;
  tipo: string;
  viaje: Viaje & { salida?: string | null; llegadaEstimada: string | null };
}

export type Tono = 'info' | 'success' | 'danger' | 'pending' | 'neutral';

const states: Record<string, { label: string; tone: Tono }> = {
  programado: { label: 'Programado', tone: 'pending' },
  en_ruta: { label: 'En ruta', tone: 'info' },
  retrasado: { label: 'Con retraso', tone: 'danger' },
  finalizado: { label: 'Entregado', tone: 'success' },
};

const dayMs = 86_400_000;
/** Ecuador continental: UTC−5 todo el año. */
const ecuadorOffsetMs = 5 * 3_600_000;
const minProgress = 0.05;
const maxProgress = 0.95;

export function shipmentDate(value?: string | null): number | null {
  const date = Date.parse(value ?? '');
  return Number.isFinite(date) ? date : null;
}

/** «2 dic 2026», en hora de Ecuador. */
export function dayLabel(value: number | string | null | undefined): string {
  const date = typeof value === 'number' ? value : shipmentDate(value);
  return date === null ? 'Por confirmar' : formatDate(date);
}

export function timeLabel(value: number): string {
  return formatTime(value);
}

/** Ciudad de un puerto: «Guayaquil (Puerto Marítimo - ECU)» → «Guayaquil». */
export function portCity(port: string): string | null {
  const name = port.split(' (', 1)[0].trim();
  return name && name !== 'N/A' ? name : null;
}

export function shipmentRoute(viaje: Viaje): string {
  const origin = portCity(viaje.origen);
  const destination = portCity(viaje.destino);
  return origin || destination
    ? `${origin ?? 'Origen por confirmar'} → ${destination ?? 'Destino por confirmar'}`
    : 'Ruta por confirmar';
}

function hasVoyage(viaje: Viaje | null): viaje is Viaje {
  return viaje !== null && viaje.id !== null;
}

export function shipmentState(viaje: Viaje | null): string {
  return hasVoyage(viaje) ? states[viaje.estado]?.label ?? 'Estado por confirmar' : 'Sin viaje asignado';
}

export function shipmentTone(viaje: Viaje | null): Tono {
  return hasVoyage(viaje) ? states[viaje.estado]?.tone ?? 'neutral' : 'neutral';
}

/** Tiempo hasta la llegada en lenguaje natural; vacío si no hay fecha o el envío ya llegó. */
export function arrivalNote(eta: number | null, state: string, now = Date.now()): string {
  if (eta === null || state === 'finalizado') return '';
  const days = Math.floor((eta - ecuadorOffsetMs) / dayMs) - Math.floor((now - ecuadorOffsetMs) / dayMs);
  if (days === 0) return 'Llega hoy';
  if (days === 1) return 'Llega mañana';
  if (days > 1) return `Llega en ${days} días`;
  return days === -1 ? 'Se esperaba ayer' : `Se esperaba hace ${-days} días`;
}

/** Avance estimado por fechas (0–1); `null` si no se puede calcular. */
export function shipmentProgress(viaje: Viaje | null, departure: number | null, eta: number | null, now = Date.now()): number | null {
  if (!hasVoyage(viaje)) return null;
  if (viaje.estado === 'finalizado') return 1;
  if (viaje.estado === 'programado') return 0;
  if (departure === null || eta === null || eta <= departure) return null;
  return Math.min(maxProgress, Math.max(minProgress, (now - departure) / (eta - departure)));
}

const photos: Record<string, string> = {
  programado: 'patio-contenedores-frankfurt',
  en_ruta: 'buque-portacontenedores-compacta',
  retrasado: 'terminal-nocturna-vancouver',
  finalizado: 'retiro-camiones-manila',
};

/** Foto de la etapa en que está el envío. */
export function shipmentPhoto(viaje: Viaje | null): string {
  return `assets/web/${photos[viaje?.estado ?? ''] ?? photos['programado']}.webp`;
}

/** Texto para comparar en una búsqueda: sin mayúsculas ni tildes. */
export function normalize(text: string): string {
  return text.toLocaleLowerCase('es-EC').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

/** «seco» → «Seco». */
export function capital(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}
