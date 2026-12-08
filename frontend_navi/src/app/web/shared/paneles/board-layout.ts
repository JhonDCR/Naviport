export const kindLabels = {
  image: 'Imagen', kpi: 'KPI', line: 'Línea', area: 'Área', bar: 'Columnas', stacked: 'Apiladas', pie: 'Torta', donut: 'Anillo',
  funnel: 'Embudo', heatmap: 'Matriz', gauge: 'Medidor', table: 'Tabla', map: 'Mapa',
  stackedHorizontal: 'Barras apiladas', stackedArea: 'Área apilada', dual: 'Doble eje',
  rose: 'Rosa', radar: 'Radar', scatter: 'Dispersión', gantt: 'Cronograma',
} as const;
export const kindDescriptions: Record<keyof typeof kindLabels, string> = {
  image: 'Imagen o logo por URL HTTPS',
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
  trips: 'Viajes', tonnes: 'Carga movilizada', containers: 'Contenedores', ontime: 'Arribos a tiempo',
  occupancy: 'Ocupación por peso', routes: 'Rutas', states: 'Estado de los viajes',
  fleet: 'Buques registrados', ports: 'Puertos registrados', cargo: 'Cargas registradas',
  alerts: 'Alertas activas', incidents: 'Incidentes registrados', quotes: 'Cotizaciones pendientes (Admin)',
  revenue: 'Ingresos operativos',
} as const;
export type WidgetKind = keyof typeof kindLabels;
export type WidgetMetric = keyof typeof metricLabels;
export const sourceMetrics = ['fleet', 'ports', 'cargo', 'alerts', 'incidents', 'quotes', 'revenue'] as const;
export type SourceMetric = typeof sourceMetrics[number];
export function isSourceMetric(metric: WidgetMetric): metric is SourceMetric {
  return sourceMetrics.some(item => item === metric);
}
export const defaultTargets: Partial<Record<WidgetMetric, number>> = { occupancy: 80, ontime: 95 };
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
  operation: ['funnel', 'heatmap', 'gauge', 'table', 'map', 'gantt', 'image'],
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
  imageUrl?: string;
  color?: string;
  background?: 'muted' | 'accent';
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

export function validImageUrl(value?: string): boolean {
  if (!value || value.length > 2048 || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

export function widgetLabel(widget: BoardWidget): string {
  return widget.kind === 'image' ? kindLabels.image : metricLabels[widget.metric];
}

export function metricsFor(kind: WidgetKind): WidgetMetric[] {
  if (kind === 'image' || kind === 'map') return ['trips'];
  if (kind === 'gantt') return ['trips'];
  if (kind === 'radar') return ['routes'];
  if (kind === 'dual' || kind === 'scatter') return ['tonnes'];
  if (kind === 'gauge') return ['occupancy', 'ontime'];
  if (kind === 'funnel') return ['trips', 'tonnes', 'containers'];
  if (kind === 'stacked' || kind === 'stackedHorizontal' || kind === 'stackedArea') return ['trips', 'tonnes', 'containers'];
  if (kind === 'donut' || kind === 'pie' || kind === 'rose') return ['states', 'routes', 'trips', 'tonnes', 'containers'];
  if (kind === 'kpi') return ['trips', 'tonnes', 'containers', 'ontime', 'occupancy', ...sourceMetrics];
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
      widgets = [
        makeWidget('kpi', 'revenue', 3), makeWidget('kpi', 'ontime', 3),
        makeWidget('kpi', 'occupancy', 3), makeWidget('kpi', 'trips', 3),
        makeWidget('dual', 'tonnes', 8), makeWidget('donut', 'states', 4),
        makeWidget('stackedArea', 'containers', 12),
      ];
      break;
    case 'routes':
      widgets = [makeWidget('bar', 'routes', 6), makeWidget('heatmap', 'trips', 6), makeWidget('table', 'routes', 12)];
      break;
    case 'empty': widgets = []; break;
  }
  return { id: crypto.randomUUID(), name, template, widgets };
}
