import { tripOnTime, tripRoute, tripStates, type Trip } from '../../shared/paneles/board-data';
import { daysFromToday } from '../../shared/ui/format';

/** Cálculos de la página de Inicio sobre los viajes de la API. */

const topRoutes = 5;

export interface ActiveTrip {
  code: string;
  vessel: string;
  route: string;
  eta: number | null;
  overdue: boolean;
  tone: 'danger' | 'info';
  status: string;
}

/** Viajes en curso: navegando o con retraso y todavía sin llegada registrada. */
export function activeTrips(trips: readonly Trip[]): Trip[] {
  return trips.filter(({ estado, fechas }) => (estado === 'en_ruta' || estado === 'retrasado') && !fechas?.llegadaReal);
}

function arrivalStatus(estado: Trip['estado'], days: number | null): string {
  if (days === null) return estado === 'retrasado' ? 'Con retraso' : 'Sin fecha prevista';
  if (days < 0) return days === -1 ? '1 día de atraso' : `${-days} días de atraso`;
  if (estado === 'retrasado') return 'Con retraso';
  if (days === 0) return 'Llega hoy';
  return days === 1 ? 'Llega mañana' : `Llega en ${days} días`;
}

/** Filas de viajes en curso: primero las llegadas más atrasadas o próximas; sin fecha, al final. */
export function arrivalRows(active: readonly Trip[], now = Date.now()): ActiveTrip[] {
  return active.map(trip => {
    const time = Date.parse(trip.fechas?.llegadaEstimada ?? '');
    const eta = Number.isFinite(time) ? time : null;
    const days = eta === null ? null : daysFromToday(eta, now);
    const late = (days !== null && days < 0) || trip.estado === 'retrasado';
    return {
      code: trip.codigo, vessel: trip.buqueId?.nombre || trip.codigo, route: tripRoute(trip), eta,
      overdue: days !== null && days < 0, tone: late ? 'danger' as const : 'info' as const, status: arrivalStatus(trip.estado, days),
    };
  }).sort((a, b) => (a.eta ?? Infinity) - (b.eta ?? Infinity));
}

/** Viajes iniciados que llegaron, o siguen, dentro del plazo previsto. */
export function punctuality(trips: readonly Trip[], now = Date.now()): { count: number; total: number; rate: number | null } {
  const results = trips.map(trip => tripOnTime(trip, now)).filter(result => result !== null);
  const count = results.filter(Boolean).length;
  return { count, total: results.length, rate: results.length ? 100 * count / results.length : null };
}

/** Promedio del peso cargado sobre la capacidad, en los viajes con ambos datos. */
export function occupancy(active: readonly Trip[]): { count: number; rate: number | null } {
  const rates = active.flatMap(({ buqueId, resumenCarga }) => {
    const capacity = buqueId?.capacidadToneladas ?? 0;
    const tonnes = resumenCarga?.toneladas;
    return capacity > 0 && typeof tonnes === 'number' && tonnes >= 0 ? [100 * tonnes / capacity] : [];
  });
  return { count: rates.length, rate: rates.length ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length : null };
}

export const containersIn = (trips: readonly Trip[]): number =>
  trips.reduce((sum, trip) => sum + (trip.resumenCarga?.contenedores ?? 0), 0);

/** Rutas en curso con más contenedores. `share` es relativo a la mayor, para dibujar la barra. */
export function busiestRoutes(active: readonly Trip[]): { route: string; containers: number; share: number }[] {
  const totals = new Map<string, number>();
  for (const trip of active) {
    if (!trip.origenId?.ciudad || !trip.destinoId?.ciudad) continue;
    const route = tripRoute(trip);
    totals.set(route, (totals.get(route) ?? 0) + (trip.resumenCarga?.contenedores ?? 0));
  }
  const top = [...totals].sort((a, b) => b[1] - a[1]).slice(0, topRoutes);
  const max = Math.max(1, ...top.map(([, containers]) => containers));
  return top.map(([route, containers]) => ({ route, containers, share: 100 * containers / max }));
}

/** Viajes por estado, en el orden del recorrido. */
export function tripsByState(trips: readonly Trip[]): { key: Trip['estado']; label: string; color: string; count: number }[] {
  return tripStates.map(state => ({ ...state, count: trips.filter(trip => trip.estado === state.key).length }));
}
