import { isRecord } from '../api/web-api';

export type TipoMantenimiento = 'preventivo' | 'correctivo';
export type EstadoMantenimiento = 'pendiente' | 'completado';
/** Lo que se ve en pantalla: un pendiente con la fecha pasada está vencido. */
export type Situacion = EstadoMantenimiento | 'vencido';

export interface Mantenimiento {
  _id: string;
  buqueId?: Record<string, unknown> | string;
  tipo: TipoMantenimiento;
  descripcion?: string;
  costoUSD?: number;
  responsable?: string;
  fechas?: { programada?: string; real?: string };
  estado: EstadoMantenimiento;
}

export const situaciones: Record<Situacion, { label: string; tone: string }> = {
  vencido: { label: 'Vencido', tone: 'danger' },
  pendiente: { label: 'Pendiente', tone: 'pending' },
  completado: { label: 'Completado', tone: 'success' },
};

export function situacion(item: Mantenimiento, now = Date.now()): Situacion {
  return item.estado === 'pendiente' && Date.parse(item.fechas?.programada ?? '') < now ? 'vencido' : item.estado;
}

export function buque(item: Mantenimiento): { id: string; nombre: string; imo: string; enMantenimiento: boolean } {
  const ship = item.buqueId;
  if (!isRecord(ship)) return { id: ship ?? '', nombre: ship || 'Buque sin asignar', imo: '', enMantenimiento: false };
  const text = (key: string) => typeof ship[key] === 'string' ? ship[key] : '';
  return { id: text('_id'), nombre: text('nombre') || 'Buque', imo: text('imo'), enMantenimiento: ship['estado'] === 'mantenimiento' };
}

const urgencia: Record<Situacion, number> = { vencido: 0, pendiente: 1, completado: 2 };
const programada = (item: Mantenimiento) => Date.parse(item.fechas?.programada ?? '') || 0;

/** Vencidos y próximos primero (fecha ascendente); luego los completados, del más reciente al más antiguo. */
export function ordenar(items: readonly Mantenimiento[], now = Date.now()): Mantenimiento[] {
  return [...items].sort((a, b) => {
    const rank = urgencia[situacion(a, now)] - urgencia[situacion(b, now)];
    return rank || (a.estado === 'completado' ? programada(b) - programada(a) : programada(a) - programada(b));
  });
}
