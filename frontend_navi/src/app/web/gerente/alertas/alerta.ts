import { isRecord } from '../../shared/api/web-api';

/** Seguimiento de una alerta en la web. */
export type AlertState = 'nueva' | 'en_atencion' | 'resuelta';

export interface AlertEntry {
  state: AlertState;
  at: string;
  by: string;
}

/** Datos con los que se redacta una alerta: viajes por código y buques por IMO. */
export interface AlertContext {
  trips: ReadonlyMap<string, { vessel: string; route: string; record?: Record<string, unknown> }>;
  vessels: ReadonlyMap<string, string>;
}

export interface AlertText {
  title: string;
  detail: string;
  link: { path: string; query?: Record<string, string>; label: string } | null;
}

export type AlertKind = 'retraso' | 'averia' | 'mantenimiento' | 'incidente' | 'otra';

export interface Alert extends AlertText {
  kind: AlertKind;
  /** Viaje del que trata, tal como lo da la API, para dibujar su ruta. */
  trip: Record<string, unknown> | null;
  /** Referencia del servidor (`tipo:identificador`); única por alerta. */
  reference: string;
  /** Registro de seguimiento; sin él la alerta solo se puede cerrar. */
  trackingId: string | null;
  /** Sigue vigente en la operación. */
  active: boolean;
  state: AlertState;
  updated: string | null;
  history: readonly AlertEntry[];
  /** Cerrarla también modifica incidentes o el viaje; aquí se explican esos cambios. */
  effects: readonly string[];
}

export const alertStates: Record<AlertState, { label: string; plural: string; tone: 'danger' | 'pending' | 'success' }> = {
  nueva: { label: 'Nueva', plural: 'Nuevas', tone: 'danger' },
  en_atencion: { label: 'En atención', plural: 'En atención', tone: 'pending' },
  resuelta: { label: 'Resuelta', plural: 'Resueltas', tone: 'success' },
};

export const emptyContext: AlertContext = { trips: new Map(), vessels: new Map() };
const incidentPrefix = 'incidente_';
const incidentsPage = '/gerente/incidentes';

function split(reference: string): { type: string; id: string } {
  const at = reference.indexOf(':');
  return at > 0 ? { type: reference.slice(0, at), id: reference.slice(at + 1) || reference } : { type: 'alerta', id: reference };
}

const sentence = (text: string): string => text.charAt(0).toLocaleUpperCase('es') + text.slice(1).replaceAll('_', ' ');

const incidentNames: Record<string, string> = { averia: 'avería' };

function kindOf(type: string): AlertKind {
  if (type === 'viaje_retrasado') return 'retraso';
  if (type === 'mantenimiento_vencido') return 'mantenimiento';
  if (type.includes('averia')) return 'averia';
  return type.startsWith(incidentPrefix) ? 'incidente' : 'otra';
}

/** Redacta la referencia del servidor en lenguaje de la operación. */
export function alertText(reference: string, context: AlertContext): AlertText {
  const { type, id } = split(reference);
  if (type === 'mantenimiento_vencido') {
    return { title: 'Mantenimiento vencido', detail: context.vessels.get(id) ?? `Buque ${id}`, link: { path: '/gerente/flota/mantenimientos', label: 'Ver mantenimientos' } };
  }
  if (type === 'averia_detectada') {
    return { title: 'Avería detectada', detail: `Contenedor ${id}`, link: { path: incidentsPage, label: 'Ver incidentes' } };
  }
  const trip = context.trips.get(id);
  const detail = trip ? `${trip.vessel} · ${trip.route}` : `Viaje ${id}`;
  if (type === 'viaje_retrasado') {
    return {
      title: `Viaje ${id} con retraso`,
      detail: trip ? detail : 'Sin datos del viaje',
      link: trip ? { path: '/gerente/flota', query: { q: trip.vessel }, label: 'Ver buque' } : null,
    };
  }
  if (type.startsWith(incidentPrefix)) {
    return { title: `Incidente: ${incidentNames[type.slice(incidentPrefix.length)] ?? sentence(type.slice(incidentPrefix.length)).toLocaleLowerCase('es')}`, detail, link: { path: incidentsPage, label: 'Ver incidentes' } };
  }
  return { title: sentence(type), detail: id, link: null };
}

/** Lo que el servidor cambia, además de la alerta, al cerrarla con su causa. */
function closingEffects(reference: string): string[] {
  const { type, id } = split(reference);
  if (type === 'viaje_retrasado') {
    return [`Los incidentes de retraso o de gravedad alta del viaje ${id} pasarán a «Resuelto».`, 'Si el viaje sigue retrasado, volverá a «En ruta».'];
  }
  if (type.startsWith(incidentPrefix)) return [`Los incidentes de este tipo del viaje ${id} pasarán a «Resuelto».`];
  if (type === 'averia_detectada') return [`Las averías registradas del contenedor ${id} pasarán a «Resuelto».`];
  return [];
}

const isState = (value: unknown): value is AlertState => typeof value === 'string' && Object.hasOwn(alertStates, value);

function toHistory(value: unknown): AlertEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => isRecord(entry) && isState(entry['state']) && typeof entry['at'] === 'string'
    ? [{ state: entry['state'], at: entry['at'], by: typeof entry['by'] === 'string' ? entry['by'] : 'Sistema' }] : []);
}

const order: Record<AlertState, number> = { nueva: 0, en_atencion: 1, resuelta: 2 };

function describe(reference: string, context: AlertContext): AlertText & Pick<Alert, 'kind' | 'trip'> {
  const { type, id } = split(reference);
  return { ...alertText(reference, context), kind: kindOf(type), trip: context.trips.get(id)?.record ?? null };
}

/** Une las alertas vigentes con su seguimiento: una sola lista, sin repetir, con lo pendiente primero. */
export function mergeAlerts(
  activeRows: readonly Record<string, unknown>[], trackedRows: readonly Record<string, unknown>[], context: AlertContext,
): Alert[] {
  const pendingActive = new Set(activeRows.flatMap(row => typeof row['id'] === 'string' && row['id'] ? [row['id']] : []));
  const alerts: Alert[] = [];
  const add = (reference: string, fields: Pick<Alert, 'trackingId' | 'state' | 'updated' | 'history'>, active: boolean) =>
    alerts.push({ reference, ...fields, active, effects: active ? closingEffects(reference) : [], ...describe(reference, context) });

  for (const row of trackedRows) {
    const reference = row['reference'];
    if (typeof reference !== 'string' || !isState(row['state'])) continue;
    const active = pendingActive.delete(reference);
    // Una alerta vigente no puede mostrarse como resuelta aunque su seguimiento anterior lo esté.
    const reopened = active && row['state'] === 'resuelta';
    add(reference, {
      trackingId: typeof row['_id'] === 'string' && !reopened ? row['_id'] : null,
      state: reopened ? 'nueva' : row['state'],
      updated: typeof row['updated'] === 'string' ? row['updated'] : null,
      history: toHistory(row['history']),
    }, active);
  }
  for (const reference of pendingActive) add(reference, { trackingId: null, state: 'nueva', updated: null, history: [] }, true);
  return alerts.sort((a, b) => order[a.state] - order[b.state] || (b.updated ?? '9').localeCompare(a.updated ?? '9'));
}
