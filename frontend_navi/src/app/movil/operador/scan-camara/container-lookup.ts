import { ETIQUETAS_ESTADO_VIAJE } from '../../../shared/estados-viaje';

/** Carga tal como la devuelve `GET /cargas?q=` (viaje, buque y puertos poblados). Solo se tipan los campos usados. */
export interface ApiCargaBusqueda {
  codigoContenedor?: string;
  tipo?: string;
  pesoToneladas?: number;
  viajeId?: {
    codigo?: string;
    estado?: string;
    fechas?: { llegadaEstimada?: string | null };
    buqueId?: { nombre?: string } | null;
    origenId?: { ciudad?: string; nombre?: string } | null;
    destinoId?: { ciudad?: string; nombre?: string } | null;
  } | null;
}

/** Lo que el operador ve del contenedor antes de guardar la inspección. */
export interface ContainerSummary {
  code: string;
  cargo: string;
  vessel: string;
  route: string;
  status: string;
  eta: string;
}

const statusLabels: Record<string, string> = { ...ETIQUETAS_ESTADO_VIAJE, finalizado: 'Viaje finalizado' };

const normalize = (code: string) => code.trim().toUpperCase().replace(/^#/, '').replace(/[\s-]/g, '');
const place = (port?: { ciudad?: string; nombre?: string } | null) => port?.ciudad || port?.nombre || 'Por confirmar';

/** Días hasta la llegada prevista, redondeados hacia arriba; texto claro si ya pasó o falta la fecha. */
export function etaLabel(arrival: string | null | undefined, status: string | undefined, now: number): string {
  if (status === 'finalizado') return 'Entregado';
  const time = arrival ? Date.parse(arrival) : Number.NaN;
  if (!Number.isFinite(time)) return 'Llegada por confirmar';
  const days = Math.ceil((time - now) / 86_400_000);
  if (days < 0) return 'Llegada prevista vencida';
  if (days === 0) return 'Llega hoy';
  return `Llega en ${days} ${days === 1 ? 'día' : 'días'}`;
}

/**
 * Resumen del contenedor cuyo código coincide exactamente con el leído (sin «#», espacios ni guiones).
 * `null` si la búsqueda no devolvió ese contenedor: el operador sabe antes de guardar que el servidor lo rechazará.
 */
export function summarizeContainer(results: readonly ApiCargaBusqueda[], code: string, now = Date.now()): ContainerSummary | null {
  const wanted = normalize(code);
  const match = results.find((item) => item.codigoContenedor && normalize(item.codigoContenedor) === wanted);
  if (!match) return null;
  const voyage = match.viajeId ?? null;
  const cargo = [match.tipo, typeof match.pesoToneladas === 'number' ? `${match.pesoToneladas} t` : null].filter(Boolean).join(' · ');
  return {
    code: match.codigoContenedor ?? code,
    cargo: cargo || 'Carga registrada',
    vessel: voyage?.buqueId?.nombre || 'Buque por asignar',
    route: voyage ? `${place(voyage.origenId)} → ${place(voyage.destinoId)}` : 'Sin viaje asignado',
    status: (voyage?.estado && statusLabels[voyage.estado]) || 'Sin viaje asignado',
    eta: voyage ? etaLabel(voyage.fechas?.llegadaEstimada, voyage.estado, now) : 'Llegada por confirmar',
  };
}
