import type { BoardWidget, SourceMetric } from './board-layout';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { isReportData } from '../reportes/report.models';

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
  finanzas?: { ingresosEstimadosUSD?: number; costoOperativoUSD?: number };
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
  const revenue = measurement(trip.finanzas?.ingresosEstimadosUSD);
  const cost = measurement(trip.finanzas?.costoOperativoUSD);
  const vessel = trip.buqueId?.nombre || 'Buque por confirmar';
  const route = tripRoute(trip);
  const state = tripStatusLabels[trip.estado] ?? 'Por confirmar';
  return {
    code: trip.codigo, vessel, date, route, state, status: trip.estado,
    departureMs, estimate,
    transitDays: Number.isFinite(actual) && actual >= departureMs ? (actual - departureMs) / dayMs : null,
    containers: measurement(trip.resumenCarga?.contenedores), tonnes,
    estimatedRevenue: revenue,
    estimatedMargin: revenue !== null && cost !== null ? revenue - cost : null,
    occupancy: capacity && tonnes !== null ? tonnes / capacity * 100 : null,
    ontime: trip.estado === 'finalizado' && Number.isFinite(actual) && Number.isFinite(estimate)
      ? Number(actual <= estimate) * 100 : null,
    arrived: Number.isFinite(actual) && trip.estado === 'finalizado',
    search: normalized([trip.codigo, vessel, route, state].join(' ')),
  };
}

export type TripRow = ReturnType<typeof tripRow>;

export function tripRoute(trip: Trip): string {
  return [trip.origenId?.ciudad || 'Origen por confirmar', trip.destinoId?.ciudad || 'Destino por confirmar'].join(' → ');
}

function periodBounds(from: string, to: string, period: BoardWidget['period'], today = Date.now()) {
  const lastDay = localDay.format(today);
  const firstDay = period === 'all' ? '' : new Date(Date.parse(lastDay) - (Number(period) - 1) * dayMs).toISOString().slice(0, 10);
  const lower = from > firstDay ? from : firstDay;
  const upper = period === 'all' || (to && to < lastDay) ? to : lastDay;
  return { lower, upper };
}

export function periodRows(rows: readonly TripRow[], from: string, to: string, period: BoardWidget['period'], today = Date.now()) {
  const { lower, upper } = periodBounds(from, to, period, today);
  return rows.filter(({ date }) => (!lower || date >= lower) && (!upper || (!!date && date <= upper)));
}

const sourceEndpoints = {
  fleet: 'buques', ports: 'puertos', cargo: 'cargas', alerts: 'kpis/alertas-activas',
  incidents: 'incidentes', quotes: 'cotizaciones', maintenance: 'mantenimientos',
  customs: 'cargas', scans: 'scanner/historial?page=1&limit=100',
  shifts: 'auth/turnos', operators: 'auth/turnos', customers: 'cargas',
};

const inFlight = new Map<string, Promise<unknown>>();
function readSource(path: string, token: string): Promise<unknown> {
  const key = JSON.stringify([token, path]);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const pending = webRequest(path, { token }).then(response => {
    if (response.status === 403) throw new Error('Tu cuenta no tiene acceso a esta fuente.');
    if (!response.ok) throw new Error('No se pudo consultar la fuente.');
    return readWebData(response);
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

function sourceRows(data: unknown): Record<string, unknown>[] | null {
  if (Array.isArray(data) && data.every(isRecord)) return data;
  if (isRecord(data) && Array.isArray(data['items']) && data['items'].every(isRecord)) {
    return data['items'];
  }
  return null;
}

export interface SourceValue {
  total: number;
  unit: string;
  scope: string;
  points: { label: string; value: number }[];
  items?: Record<string, unknown>[];
}

export async function sourceValue(metric: SourceMetric, token: string, from: string, to: string,
  period: BoardWidget['period']): Promise<SourceValue> {
  const { lower, upper } = periodBounds(from, to, period);
  if (lower && upper && lower > upper) throw new Error('No hay coincidencia entre los intervalos.');
  if (metric === 'revenue') {
    if (Boolean(lower) !== Boolean(upper)) throw new Error('Indica ambas fechas para consultar ingresos.');
    const data = await readSource(lower && upper
      ? 'kpis/reportes/rango?' + new URLSearchParams({ desde: lower, hasta: upper })
      : 'kpis/reportes?periodo=anio', token);
    if (!isReportData(data)) throw new Error('La fuente devolvió un reporte inválido.');
    return { total: data.ingresosUSD, unit: 'USD', scope: lower ? 'Intervalo seleccionado' : 'Reporte anual',
      points: data.evolucionIngresos.map(month => ({ label: `${month.mes} ${month.anio}`, value: month.ingresosUSD })) };
  }
  const rows = sourceRows(await readSource(sourceEndpoints[metric], token));
  if (!rows) throw new Error('La fuente devolvió datos inválidos.');
  const count = metric === 'quotes'
    ? rows.filter(row => row['estado'] === 'pendiente').length
    : metric === 'customs'
      ? rows.filter(row => isRecord(row['manifiestoAduanero'])
        && row['manifiestoAduanero']['estadoAduana'] === 'pendiente').length
      : metric === 'customers'
        ? new Set(rows.map(row => row['clienteId'] ? String(row['clienteId']) : '').filter(Boolean)).size
        : metric === 'operators'
          ? new Set(rows.filter(row => row['estado'] === 'activo')
            .map(row => row['operadorId'] ? String(row['operadorId']) : '').filter(Boolean)).size
          : rows.length;
  return {
    total: count,
    unit: '',
    points: [],
    items: rows,
    scope: metric === 'quotes'
      ? 'Consulta actual · hasta 100 pendientes'
      : metric === 'customers'
        ? 'Clientes identificados por cargas asociadas'
        : 'Consulta actual · sin filtro por fecha',
  };
}

export function rowValue(row: TripRow, metric: Metric): number | null {
  switch (metric) {
    case 'activeTrips': return row.status === 'en_ruta' || row.status === 'retrasado' ? 1 : null;
    case 'monthTonnes': return row.date.slice(0, 7) === localDay.format(Date.now()).slice(0, 7) ? row.tonnes : null;
    case 'containers': return row.containers;
    case 'tonnes': return row.tonnes;
    case 'estimatedRevenue': return row.estimatedRevenue;
    case 'estimatedMargin': return row.estimatedMargin;
    case 'occupancy': return row.occupancy;
    case 'ontime': return row.ontime;
    default: return 1;
  }
}

export function unitFor(metric: Metric): string {
  switch (metric) {
    case 'containers': return 'contenedores';
    case 'tonnes': return 't';
    case 'monthTonnes': return 't';
    case 'estimatedRevenue':
    case 'estimatedMargin': return 'USD';
    case 'ontime':
    case 'occupancy': return '%';
    default: return 'viajes';
  }
}

interface Group {
  label: string;
  value: number;
  rows: TripRow[];
  dimensions?: number[];
}

function aggregate(rows: readonly TripRow[], metric: Metric): number {
  const sum = rows.reduce((total, row) => total + (rowValue(row, metric) ?? 0), 0);
  return metric === 'ontime' || metric === 'occupancy' ? sum / rows.length : sum;
}

function punctualityRate(rows: readonly TripRow[]): number | null {
  const completed = rows.filter(row => row.status === 'finalizado');
  if (!completed.length || completed.some(row => row.ontime === null)) return null;
  return completed.reduce((sum, row) => sum + (row.ontime ?? 0), 0) / completed.length;
}

const maxRouteSeries = 6;
const otherRouteLabel = 'Otros';

export function routeSeriesLabels(rows: readonly TripRow[], metric: Metric): string[] {
  const totals = Array.from(grouped(rows, row => row.route), ([label, members]) => ({
    label,
    value: members.reduce((sum, row) => sum + (rowValue(row, metric) ?? 0), 0),
  })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'es'));
  if (totals.length <= maxRouteSeries) return totals.map(({ label }) => label);
  return [...totals.slice(0, maxRouteSeries - 1).map(({ label }) => label), otherRouteLabel];
}

export function stackedSegments(
  rows: readonly TripRow[],
  metric: Metric,
  byRoute: boolean,
  routeLabels?: readonly string[],
): Record<string, number> {
  if (!byRoute) {
    const buckets = grouped(rows, row => row.state);
    return Object.fromEntries(Array.from(buckets, ([label, members]) => [
      label,
      members.reduce((sum, row) => sum + (rowValue(row, metric) ?? 0), 0),
    ]));
  }
  const labels = routeLabels ?? routeSeriesLabels(rows, metric);
  const includesOther = labels.includes(otherRouteLabel);
  const selectedRoutes = new Set(labels.filter(label => label !== otherRouteLabel));
  return Object.fromEntries(labels.map(label => [
    label,
    rows.filter(row => label === otherRouteLabel
      ? includesOther && !selectedRoutes.has(row.route)
      : row.route === label)
      .reduce((sum, row) => sum + (rowValue(row, metric) ?? 0), 0),
  ]));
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
  const total = metric === 'ontime'
    ? punctualityRate(rows)
    : eligible.length ? aggregate(eligible, metric) : null;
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
  } else if (kind === 'scatter' || kind === 'gantt') {
    groups = eligible.flatMap(row => {
      if (kind === 'scatter' && row.transitDays !== null && row.tonnes !== null && row.arrived) {
        return [{ ...make(row.code, [row]), dimensions: [row.transitDays, row.tonnes] }];
      }
      if (kind === 'gantt' && row.status === 'programado' && row.estimate > row.departureMs) {
        return [{ ...make(row.code, [row]), dimensions: [row.departureMs, row.estimate] }];
      }
      return [];
    });
  } else if (kind === 'radar') {
    const routes = grouped(eligible, row => row.route);
    const mean = (members: TripRow[], key: 'occupancy' | 'ontime') => {
      const measured = members.flatMap(row => row[key] ?? []);
      return measured.length ? measured.reduce((sum, value) => sum + value, 0) / measured.length : null;
    };
    groups = [...routes].sort((a, b) => b[1].length - a[1].length).flatMap(([label, members]) => {
      const load = mean(members, 'occupancy');
      const punctuality = mean(members, 'ontime');
      return load === null || punctuality === null ? [] : [{ ...make(label, members),
        dimensions: [load, punctuality, 100 * members.filter(row => row.arrived).length / members.length],
      }];
    }).slice(0, 6);
  } else if (['line', 'area', 'kpi', 'stackedArea', 'dual'].includes(kind)) {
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
    if ((kind === 'donut' || kind === 'pie' || kind === 'rose') && groups.length > 5) {
      const remainder = groups.slice(4);
      groups = [
        ...groups.slice(0, 4),
        make('Otros', remainder.flatMap((group) => group.rows)),
      ];
    }
  }
  return { groups, total, eligible, unit: unitFor(metric), description };
}
