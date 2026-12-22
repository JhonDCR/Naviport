import { environment } from '../../../../environments/environment';
import { isRecord } from '../api/web-api';

type Reference = Record<string, unknown> | string;
export type EstadoIncidente = 'abierto' | 'en_revision' | 'resuelto';
export type EstadoSello = 'ok' | 'sello_roto' | 'averia';

export interface Incidente {
  _id: string;
  viajeId?: Reference;
  buqueId?: Reference;
  operadorId?: Reference;
  codigoContenedor?: string;
  tipo: string;
  descripcion: string;
  gravedad: string;
  estado: EstadoIncidente;
  fecha: string;
  fechaResolucion?: string;
  evidenciaImagen?: { rutaArchivo?: string } | null;
}

export interface Inspeccion {
  id: string;
  codigoLeido: string;
  buqueNombre: string;
  observaciones?: string | null;
  rutaArchivo?: string | null;
  confianza: number;
  estadoSello: EstadoSello;
  fecha: string;
}

export interface Turno {
  _id: string;
  operadorId?: Reference;
  tipoTurno?: string;
  horarioAsignado?: string;
  fechaInicio: string;
  fechaFin?: string;
  estado: 'activo' | 'finalizado';
  escaneosRealizados?: number;
  incidentesReportados?: number;
  observacionesCierre?: string;
}

interface Etiqueta {
  label: string;
  tone: string;
}

export const estadosIncidente: Record<EstadoIncidente, Etiqueta> = {
  abierto: { label: 'Abierto', tone: 'danger' },
  en_revision: { label: 'En revisión', tone: 'pending' },
  resuelto: { label: 'Resuelto', tone: 'success' },
};

export const estadosSello: Record<EstadoSello, Etiqueta> = {
  ok: { label: 'Intacto', tone: 'success' },
  sello_roto: { label: 'Sello roto', tone: 'danger' },
  averia: { label: 'Avería', tone: 'danger' },
};

const tipos: Record<string, string> = { retraso: 'Retraso', averia: 'Avería', clima: 'Clima' };
const gravedades: Record<string, number> = { alta: 0, media: 1, baja: 2 };
const orden: Record<EstadoIncidente, number> = { abierto: 0, en_revision: 1, resuelto: 2 };

export const tipoIncidente = (incidente: Incidente): string => tipos[incidente.tipo] ?? incidente.tipo;

/** Nombre o código de un viaje, buque u operador, venga completo o solo como referencia. */
export function nombreDe(ref: Reference | undefined): string {
  if (!isRecord(ref)) return ref || '—';
  return [ref['nombre'], ref['codigo'], ref['correo'], ref['_id']].find((value): value is string => typeof value === 'string' && !!value) ?? '—';
}

/** Sin resolver primero y, dentro de cada estado, lo más grave y reciente. */
export function ordenarIncidentes(incidentes: readonly Incidente[]): Incidente[] {
  return [...incidentes].sort((a, b) => orden[a.estado] - orden[b.estado]
    || (a.estado === 'resuelto' ? 0 : (gravedades[a.gravedad] ?? 3) - (gravedades[b.gravedad] ?? 3))
    || b.fecha.localeCompare(a.fecha));
}

/** Lo que el servidor cambia además del incidente al resolverlo o reabrirlo. */
export function consecuencias(incidente: Incidente, siguiente: EstadoIncidente): string[] {
  const grave = incidente.tipo === 'retraso' || incidente.gravedad === 'alta';
  if (siguiente === 'resuelto') {
    return grave
      ? ['Se retiran las alertas de este incidente.', 'Si era lo último que retrasaba el viaje, el viaje vuelve a «En ruta».']
      : ['Se retiran las alertas de este incidente.'];
  }
  if (incidente.estado === 'resuelto') {
    return grave ? ['Se vuelve a generar su alerta.', 'El viaje pasa a «Con retraso» si no ha finalizado.'] : ['Se vuelve a generar su alerta.'];
  }
  return [];
}

const archivos = environment.webApiBaseUrl.replace(/\/api\/v1\/?$/u, '');

/** Dirección completa de una foto guardada por el servidor. */
export function urlArchivo(ruta?: string | null): string | null {
  if (!ruta) return null;
  return /^https?:\/\//iu.test(ruta) ? ruta : `${archivos}${ruta.startsWith('/') ? '' : '/'}${ruta}`;
}
