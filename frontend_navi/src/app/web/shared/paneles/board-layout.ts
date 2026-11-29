export const kindLabels = {
  kpi: 'KPI', line: 'Línea', area: 'Área', bar: 'Columnas', stacked: 'Apiladas', pie: 'Torta', donut: 'Anillo',
  funnel: 'Embudo', heatmap: 'Matriz', gauge: 'Medidor', table: 'Tabla', map: 'Mapa',
  stackedHorizontal: 'Barras apiladas', stackedArea: 'Área apilada', dual: 'Doble eje',
  rose: 'Rosa', radar: 'Radar', scatter: 'Dispersión', gantt: 'Cronograma',
} as const;
export const kindDescriptions: Record<keyof typeof kindLabels, string> = {
  kpi: 'Valor frente a la meta',
  line: 'Tendencia en el tiempo',
  area: 'Volumen acumulado',
  bar: 'Comparar categorías',
  stacked: 'Partes de un total',
  pie: 'Proporciones simples',
  donut: 'Total y partes',
  funnel: 'Etapas y conversión',
  heatmap: 'Valores por fila y columna',
  gauge: 'Avance hacia la meta',
  table: 'Detalle con filtros',
  map: 'Flota y rutas',
  stackedHorizontal: 'Composición por ruta, en horizontal',
  stackedArea: 'Composición por mes y estado',
  dual: 'Carga y puntualidad por mes',
  rose: 'Magnitud por categoría',
  radar: 'Ocupación, puntualidad y finalización por ruta',
  scatter: 'Carga frente a días de tránsito',
  gantt: 'Fechas estimadas de viajes programados',
};
export const metricLabels = {
  trips: 'Viajes', activeTrips: 'Viajes activos', monthTonnes: 'Toneladas del mes',
  tonnes: 'Carga movilizada', containers: 'Contenedores', ontime: 'Puntualidad',
  estimatedRevenue: 'Ingresos estimados', estimatedMargin: 'Margen estimado',
  occupancy: 'Ocupación por peso', routes: 'Rutas', states: 'Estado de los viajes',
  fleet: 'Buques registrados', ports: 'Puertos registrados', cargo: 'Cargas registradas',
  alerts: 'Alertas activas', incidents: 'Incidentes registrados', quotes: 'Cotizaciones pendientes (Admin)',
  maintenance: 'Mantenimientos', customs: 'Manifiestos pendientes', scans: 'Escaneos IA',
  shifts: 'Turnos', operators: 'Operadores activos', customers: 'Clientes con cargas',
  revenue: 'Ingresos estimados',
} as const;
export type WidgetKind = keyof typeof kindLabels;
export type WidgetMetric = keyof typeof metricLabels;
export const sourceMetrics = [
  'fleet', 'ports', 'cargo', 'alerts', 'incidents', 'quotes', 'revenue',
  'maintenance', 'customs', 'scans', 'shifts', 'operators', 'customers',
] as const;
export type SourceMetric = typeof sourceMetrics[number];
export const punctualityTarget = 90;
export function isSourceMetric(metric: WidgetMetric): metric is SourceMetric {
  return sourceMetrics.some(item => item === metric);
}
export const defaultTargets: Partial<Record<WidgetMetric, number>> = { occupancy: 80, ontime: punctualityTarget };
const kpiMetrics: WidgetMetric[] = [
  'trips', 'tonnes', 'containers', 'ontime', 'occupancy',
  'activeTrips', 'monthTonnes', 'estimatedRevenue', 'estimatedMargin',
  ...sourceMetrics,
];
export const maxGroupMetrics = 3;
export const kpiVariantLabels = {
  card: 'Tarjeta',
  trend: 'Tarjeta con variación',
  target: 'KPI con meta',
  status: 'KPI de estado',
  group: 'Grupo de tarjetas',
} as const;
export type KpiVariant = keyof typeof kpiVariantLabels;
export const visualCategories = {
  all: 'Todos',
  kpi: 'KPI',
  trend: 'Tendencia',
  comparison: 'Comparación',
  composition: 'Composición',
  operation: 'Operación',
} as const;
export type VisualCategory = keyof typeof visualCategories;
export const kindsByCategory: Record<VisualCategory, readonly WidgetKind[]> = {
  all: Object.keys(kindLabels) as WidgetKind[],
  kpi: ['kpi'],
  trend: ['line', 'area', 'stackedArea', 'dual'],
  comparison: ['bar', 'stacked', 'stackedHorizontal', 'radar', 'scatter'],
  composition: ['pie', 'donut', 'rose'],
  operation: ['funnel', 'heatmap', 'gauge', 'table', 'map', 'gantt'],
};
export type WidgetPeriod = 'all' | '30' | '90';
export const widths = [2, 3, 4, 6, 8, 12] as const;
export const heightLabels = { compact: 'Compacta', normal: 'Media', tall: 'Alta' } as const;
export const periodLabels = { all: 'Todo el intervalo', '30': 'Últimos 30 días', '90': 'Últimos 90 días' } as const;
export const templateLabels = {
  operation: 'Operación', fleet: 'Flota', commercial: 'Comercial', executive: 'Ejecutivo',
  capacity: 'Capacidad', routes: 'Rutas', empty: 'En blanco',
} as const;
export type BoardTemplate = keyof typeof templateLabels;
export interface BoardWidget {
  id: string;
  kind: WidgetKind;
  metric: WidgetMetric;
  period: WidgetPeriod;
  width: typeof widths[number];
  height: keyof typeof heightLabels;
  kpiVariant?: KpiVariant;
  target?: number | null;
  groupMetrics?: WidgetMetric[];
}
export interface Board {
  id: string;
  name: string;
  template: BoardTemplate;
  widgets: BoardWidget[];
}
export interface BoardLayout {
  boards: Board[];
  active: string;
}

export function metricsFor(kind: WidgetKind): WidgetMetric[] {
  if (kind === 'map') return ['trips'];
  if (kind === 'gantt') return ['trips'];
  if (kind === 'radar') return ['routes'];
  if (kind === 'dual') return ['estimatedRevenue'];
  if (kind === 'scatter') return ['tonnes'];
  if (kind === 'gauge') return ['occupancy', 'ontime'];
  if (kind === 'funnel') return ['trips', 'tonnes', 'containers'];
  if (kind === 'stacked' || kind === 'stackedHorizontal' || kind === 'stackedArea') return ['trips', 'tonnes', 'containers'];
  if (kind === 'table') return ['trips', 'alerts'];
  if (kind === 'donut' || kind === 'pie' || kind === 'rose') return ['states', 'routes', 'trips', 'tonnes', 'containers'];
  if (kind === 'kpi') return kpiMetrics;
  const tripMetrics = (Object.keys(metricLabels) as WidgetMetric[]).filter(metric => !isSourceMetric(metric));
  return kind === 'line' || kind === 'area' ? [...tripMetrics, 'revenue'] : tripMetrics;
}

export function makeWidget(kind: WidgetKind, metric: WidgetMetric, width: BoardWidget['width'] = 6): BoardWidget {
  const widget: BoardWidget = {
    id: crypto.randomUUID(), kind, metric, width, period: 'all',
    height: kind === 'kpi' ? 'compact' : 'normal',
  };
  return kind === 'kpi'
    ? { ...widget, kpiVariant: 'trend', target: defaultTargets[metric] ?? null, groupMetrics: [metric] }
    : widget;
}

export function targetFor(widget: Pick<BoardWidget, 'metric' | 'target'>): number | null {
  return widget.target === undefined ? defaultTargets[widget.metric] ?? null : widget.target;
}

export function createBoard(template: BoardTemplate, name: string): Board {
  let widgets: BoardWidget[];
  switch (template) {
    case 'operation':
      widgets = [
        makeWidget('kpi', 'containers', 3), makeWidget('kpi', 'tonnes', 3),
        makeWidget('kpi', 'occupancy', 3), makeWidget('kpi', 'ontime', 3),
        makeWidget('area', 'tonnes', 8), makeWidget('donut', 'states', 4),
        makeWidget('bar', 'routes', 6), makeWidget('table', 'trips', 6),
      ];
      break;
    case 'capacity':
      widgets = [makeWidget('gauge', 'occupancy', 4), makeWidget('area', 'tonnes', 8), makeWidget('table', 'containers', 12)];
      break;
    case 'fleet':
      widgets = [
        makeWidget('kpi', 'fleet', 3), makeWidget('kpi', 'alerts', 3),
        makeWidget('kpi', 'incidents', 3), makeWidget('kpi', 'ontime', 3),
        makeWidget('map', 'trips', 8), makeWidget('radar', 'routes', 4),
        makeWidget('gantt', 'trips', 12),
      ];
      break;
    case 'commercial':
      widgets = [
        makeWidget('kpi', 'quotes', 4), makeWidget('kpi', 'revenue', 4),
        makeWidget('kpi', 'cargo', 4), makeWidget('area', 'revenue', 8),
        makeWidget('rose', 'routes', 4),
      ];
      break;
    case 'executive':
      const executiveKpi = (metrics: WidgetMetric[], width: BoardWidget['width']): BoardWidget => ({
        ...makeWidget('kpi', metrics[0], width),
        kpiVariant: 'group',
        groupMetrics: metrics,
      });
      widgets = [
        executiveKpi(['activeTrips', 'monthTonnes', 'ontime'], 6),
        executiveKpi(['estimatedMargin', 'alerts'], 6),
        makeWidget('stackedArea', 'tonnes', 8),
        { ...makeWidget('gauge', 'ontime', 4), target: punctualityTarget },
        makeWidget('dual', 'estimatedRevenue', 6),
        makeWidget('donut', 'states', 3),
        makeWidget('map', 'trips', 3),
        makeWidget('table', 'alerts', 12),
      ];
      break;
    case 'routes':
      widgets = [makeWidget('bar', 'routes', 6), makeWidget('heatmap', 'trips', 6), makeWidget('table', 'routes', 12)];
      break;
    case 'empty': widgets = []; break;
  }
  return { id: crypto.randomUUID(), name, template, widgets };
}

const storageKey = (user: string) => 'naviport.boards.v1:' + user.trim().toLowerCase();
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const keyOf = <T extends object>(map: T, key: unknown): key is keyof T => typeof key === 'string' && Object.hasOwn(map, key);

function isWidget(value: unknown): value is BoardWidget {
  if (!isRecord(value)) return false;
  const { id, kind, metric, period, height, width } = value;
  const variant = value['kpiVariant'];
  const target = value['target'];
  const groupMetrics = value['groupMetrics'];
  return typeof id === 'string' && id.length > 0
    && keyOf(kindLabels, kind) && keyOf(metricLabels, metric) && metricsFor(kind).includes(metric)
    && keyOf(periodLabels, period) && keyOf(heightLabels, height) && widths.some((size) => size === width)
    && (variant === undefined || keyOf(kpiVariantLabels, variant))
    && (target === undefined || target === null || (typeof target === 'number' && Number.isFinite(target) && target >= 0))
    && (groupMetrics === undefined || (Array.isArray(groupMetrics)
      && groupMetrics.length > 0 && groupMetrics.length <= maxGroupMetrics
      && groupMetrics.every((item) => keyOf(metricLabels, item))));
}

export function isBoard(value: unknown): value is Board {
  if (!isRecord(value)) return false;
  const { id, name, template, widgets } = value;
  return typeof id === 'string' && id.length > 0 && typeof name === 'string' && !!name.trim()
    && keyOf(templateLabels, template) && Array.isArray(widgets) && widgets.every(isWidget)
    && new Set(widgets.map((widget) => widget.id)).size === widgets.length;
}

export function readLayout(user: string, legacyUser = '', fallback = true): BoardLayout {
  try {
    const current = localStorage.getItem(storageKey(user));
    const source = current ?? (legacyUser ? localStorage.getItem(storageKey(legacyUser)) : null);
    const data: unknown = source && JSON.parse(source);
    if (isRecord(data)) {
      const { boards, active } = data;
      if (Array.isArray(boards) && boards.length && boards.every(isBoard)
        && new Set(boards.map((board) => board.id)).size === boards.length) {
        const layout = { boards, active: boards.find((board) => board.id === active)?.id ?? boards[0].id };
        if (!current && legacyUser && writeLayout(user, layout)) localStorage.removeItem(storageKey(legacyUser));
        return layout;
      }
    }
  } catch { /* A fresh board also works when browser storage is unavailable. */ }
  if (!fallback) return { boards: [], active: '' };
  const board = createBoard('operation', 'Operación');
  return { boards: [board], active: board.id };
}

export function writeLayout(user: string, layout: BoardLayout): boolean {
  try {
    localStorage.setItem(storageKey(user), JSON.stringify(layout));
    return true;
  } catch {
    return false;
  }
}
