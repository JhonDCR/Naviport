import type { BoardWidget } from './board-layout';

export const tripStatusLabels = {
  en_ruta: 'En ruta',
  programado: 'Programado',
  finalizado: 'Finalizado',
  retrasado: 'Retrasado',
} as const;

export interface Trip {
  codigo: string;
  estado: keyof typeof tripStatusLabels;
  fechas?: { salida?: string; llegadaEstimada?: string; llegadaReal?: string };
  resumenCarga?: { contenedores?: number; toneladas?: number };
  buqueId?: { nombre: string; capacidadToneladas?: number } | null;
  origenId?: { ciudad?: string } | null;
  destinoId?: { ciudad?: string } | null;
  ultimaPosicion?: { coordinates?: [number, number] };
}

type Metric = BoardWidget['metric'];
type Kind = BoardWidget['kind'];
export const states = Object.values(tripStatusLabels);
const dayMs = 86_400_000;
const localDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit',
});
const shortMonth = new Intl.DateTimeFormat('es-EC', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const weekdays = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const numberFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
export const printNumber = (value: number | null): string => value === null ? '—' : numberFormat.format(value);
export const normalized = (value: string): string =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();

function measurement(value?: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

export function tripRow(trip: Trip) {
  const departureMs = Date.parse(trip.fechas?.salida ?? '');
  const date = Number.isFinite(departureMs) ? localDay.format(departureMs) : '';
  const actual = Date.parse(trip.fechas?.llegadaReal ?? '');
  const estimate = Date.parse(trip.fechas?.llegadaEstimada ?? '');
  const tonnes = measurement(trip.resumenCarga?.toneladas);
  const capacity = measurement(trip.buqueId?.capacidadToneladas);
  const vessel = trip.buqueId?.nombre || 'Buque por confirmar';
  const route = [trip.origenId?.ciudad || 'Origen por confirmar', trip.destinoId?.ciudad || 'Destino por confirmar'].join(' → ');
  const state = tripStatusLabels[trip.estado] ?? 'Por confirmar';
  return {
    code: trip.codigo, vessel, date, route, state, status: trip.estado,
    containers: measurement(trip.resumenCarga?.contenedores), tonnes,
    occupancy: capacity && tonnes !== null ? tonnes / capacity * 100 : null,
    ontime: trip.estado === 'finalizado' && Number.isFinite(actual) && Number.isFinite(estimate)
      ? Number(actual <= estimate) * 100 : null,
    arrived: Number.isFinite(actual) && trip.estado === 'finalizado',
    search: normalized([trip.codigo, vessel, route, state].join(' ')),
  };
}

export type TripRow = ReturnType<typeof tripRow>;

export function periodRows(rows: readonly TripRow[], from: string, to: string, period: BoardWidget['period'], today = Date.now()) {
  const lastDay = localDay.format(today);
  const firstDay = period === 'all' ? '' : new Date(Date.parse(lastDay) - (Number(period) - 1) * dayMs).toISOString().slice(0, 10);
  const lower = from > firstDay ? from : firstDay;
  const upper = period === 'all' || (to && to < lastDay) ? to : lastDay;
  return rows.filter(({ date }) => (!lower || date >= lower) && (!upper || (!!date && date <= upper)));
}

export function rowValue(row: TripRow, metric: Metric): number | null {
  switch (metric) {
    case 'containers': return row.containers;
    case 'tonnes': return row.tonnes;
    case 'occupancy': return row.occupancy;
    case 'ontime': return row.ontime;
    default: return 1;
  }
}

export function unitFor(metric: Metric): string {
  switch (metric) {
    case 'containers': return 'contenedores';
    case 'tonnes': return 't';
    case 'ontime':
    case 'occupancy': return '%';
    default: return 'viajes';
  }
}

interface Group {
  label: string;
  value: number;
  rows: TripRow[];
}

function aggregate(rows: readonly TripRow[], metric: Metric): number {
  const sum = rows.reduce((total, row) => total + (rowValue(row, metric) ?? 0), 0);
  return metric === 'ontime' || metric === 'occupancy' ? sum / rows.length : sum;
}

function grouped(rows: readonly TripRow[], key: (row: TripRow) => string): Map<string, TripRow[]> {
  const result = new Map<string, TripRow[]>();
  for (const row of rows) {
    const label = key(row);
    if (!label) continue;
    const bucket = result.get(label);
    if (bucket) bucket.push(row);
    else result.set(label, [row]);
  }
  return result;
}

export function widgetSeries(rows: readonly TripRow[], kind: Kind, metric: Metric) {
  const eligible = rows.filter((row) => rowValue(row, metric) !== null);
  const total = eligible.length ? aggregate(eligible, metric) : null;
  let groups: Group[] = [];
  let description = '';
  const make = (label: string, members: TripRow[]): Group => ({
    label, value: members.length ? aggregate(members, metric) : 0, rows: members,
  });

  if (kind === 'gauge') {
    description = metric === 'ontime' ? 'Llegadas reales en plazo sobre viajes evaluables' : 'Media por viaje con peso y capacidad registrados';
    if (eligible.length) groups = [make('Total evaluado', eligible)];
  } else if (kind === 'funnel') {
    description = 'Viajes del periodo y etapas alcanzadas';
    const started = eligible.filter((row) => row.status !== 'programado');
    const completed = started.filter((row) => row.arrived);
    groups = [make('Planificados', eligible), make('Iniciados', started), make('Completados', completed)];
  } else if (kind === 'heatmap') {
    description = 'Salidas por mes y día de la semana';
    const cells = grouped(eligible, ({ date }) => date ? date.slice(0, 7) + ' · ' + weekdays[new Date(date).getUTCDay()] : '');
    groups = Array.from(cells).sort(([a], [b]) => a.localeCompare(b)).map(([label, members]) => make(label, members));
  } else if (kind === 'line' || kind === 'area' || kind === 'kpi') {
    description = 'Por mes de salida';
    const months = grouped(eligible, ({ date }) => date.slice(0, 7));
    groups = Array.from(months).sort(([a], [b]) => a.localeCompare(b)).map(([month, members]) =>
      make(shortMonth.format(new Date(month + '-01T12:00:00Z')), members));
  } else {
    const byState = metric === 'states' || (kind === 'donut' && metric !== 'routes');
    description = byState ? 'Distribución por estado del viaje' : 'Distribución por ruta';
    groups = Array.from(grouped(eligible, (row) => byState ? row.state : row.route))
      .map(([label, members]) => make(label, members))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'es'));
    if ((kind === 'donut' || kind === 'pie') && groups.length > 5) {
      const remainder = groups.slice(4);
      groups = [
        ...groups.slice(0, 4),
        make('Otros', remainder.flatMap((group) => group.rows)),
      ];
    }
  }
  return { groups, total, eligible, unit: unitFor(metric), description };
}
