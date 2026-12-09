export const visualCategories = {
  all: 'Todos',
  kpi: 'KPI',
  trend: 'Tendencia',
  comparison: 'Comparación',
  composition: 'Composición',
  operation: 'Operación',
  content: 'Texto e imagen',
} as const;
export type VisualCategory = keyof typeof visualCategories;

/** Ficha de un tipo de visualización: nombre, descripción, categoría del catálogo y miniatura SVG (viewBox 48×30). */
interface VisualKind {
  label: string;
  description: string;
  category: Exclude<VisualCategory, 'all'>;
  miniature: string;
}

/** Registro único de tipos: agregar un tipo aquí lo incorpora al catálogo, al inspector y a la validación. */
export const visualCatalog = {
  text: { label: 'Texto', description: 'Título o etiqueta compacta', category: 'content', miniature: 'M8 6h32M24 6v19M18 25h12' },
  image: { label: 'Imagen', description: 'Imagen o logo por URL HTTPS', category: 'content', miniature: 'M4 4h40v22H4z M6 24l12-12 7 7 6-6 11 11' },
  kpi: { label: 'KPI', description: 'Valor frente a la meta', category: 'kpi', miniature: 'M3 3h42v25H3z M9 10h12m-12 10h19m6 0l3-4 3 4' },
  line: { label: 'Línea', description: 'Tendencia en el tiempo', category: 'trend', miniature: 'M3 4v21h42M6 21l9-8 9 4 9-10 10 3' },
  area: { label: 'Área', description: 'Volumen acumulado', category: 'trend', miniature: 'M4 26V20l10-7 8 3 11-10 10 4v16z' },
  bar: { label: 'Columnas', description: 'Comparar categorías', category: 'comparison', miniature: 'M4 26h40 M8 26V15h7v11m6 0V10h7v16m6 0V5h7v21' },
  stacked: { label: 'Apiladas', description: 'Partes de un total', category: 'comparison', miniature: 'M6 26V11h8v15z M20 26V7h8v19z M34 26V3h8v23z M6 18h8m6-3h8m6-4h8' },
  pie: { label: 'Torta', description: 'Proporciones simples', category: 'composition', miniature: 'M35 15a11 11 0 1 0-22 0 11 11 0 1 0 22 0 M24 4v11h11m-11 0-7 8' },
  donut: { label: 'Anillo', description: 'Total y partes', category: 'composition', miniature: 'M35 15a11 11 0 1 0-22 0 11 11 0 1 0 22 0 M29 15a5 5 0 1 0-10 0 5 5 0 1 0 10 0 M24 4v6m11 5h-6' },
  funnel: { label: 'Embudo', description: 'Etapas y conversión', category: 'operation', miniature: 'M5 4h38l-7 7H12z M14 14h20l-5 6H19z M20 23h8l-4 5z' },
  heatmap: { label: 'Matriz', description: 'Valores por fila y columna', category: 'operation', miniature: 'M7 4h34v22H7z M18 4v22m11-22v22M7 12h34M7 19h34 M9 6h7m15 8h7m-18 7h7' },
  gauge: { label: 'Medidor', description: 'Avance hacia la meta', category: 'operation', miniature: 'M7 24a17 17 0 0 1 34 0 M11 16l3 2m10-12v5m13 5-3 2m-10 6 7-11' },
  table: { label: 'Tabla', description: 'Detalle con filtros', category: 'operation', miniature: 'M5 4h38v23H5z m0 7h38m-38 8h38M17 4v23m13-23v23' },
  map: { label: 'Mapa', description: 'Flota y rutas', category: 'operation', miniature: 'M5 24V7l12-4 13 5 13-4v18l-13 5-13-5z M17 3v19m13-14v19 M10 15l11-4 13 9' },
  stackedHorizontal: { label: 'Barras apiladas', description: 'Composición por ruta, en horizontal', category: 'comparison', miniature: 'M5 4h27v5H5z M5 13h37v5H5z M5 22h30v5H5z M16 4v5m4 4v5m-3 4v5' },
  stackedArea: { label: 'Área apilada', description: 'Composición por mes y estado', category: 'trend', miniature: 'M4 26v-8l11-6 8 3 11-9 10 3v17z M4 22l12-4 8 2 10-6 10 2' },
  dual: { label: 'Doble eje', description: 'Carga y puntualidad por mes', category: 'trend', miniature: 'M4 26h40 M8 26V15h7v11m6 0V11h7v15m6 0V16h7v10 M8 8l15-3 15 5' },
  rose: { label: 'Rosa', description: 'Magnitud por categoría', category: 'composition', miniature: 'M24 15V3a12 12 0 0 1 9 4l-9 8h15a15 15 0 0 1-9 13l-6-13-6 10a12 12 0 0 1-4-18z' },
  radar: { label: 'Radar', description: 'Ocupación, puntualidad y finalización por ruta', category: 'comparison', miniature: 'M24 3l15 8-6 16H15L9 11z M24 3v24m-15-16 24 16m6-16L15 27 M24 8l8 6-7 8-8-1-4-8z' },
  scatter: { label: 'Dispersión', description: 'Carga frente a días de tránsito', category: 'comparison', miniature: 'M4 4v22h40 M11 19h2m5 2h2m2-6h2m4 2h2m-4-7h2m7 3h2m2-7h2' },
  gantt: { label: 'Cronograma', description: 'Fechas estimadas de viajes programados', category: 'operation', miniature: 'M4 5h40m-40 7h40M4 19h40M4 26h40 M10 8h15m-8 7h20m-10 7h13' },
} as const satisfies Record<string, VisualKind>;
export type WidgetKind = keyof typeof visualCatalog;
export const widgetKinds = Object.keys(visualCatalog) as WidgetKind[];
export const kindLabels = Object.fromEntries(widgetKinds.map(kind => [kind, visualCatalog[kind].label])) as Record<WidgetKind, string>;
/** Tipos de una categoría del catálogo, en el orden en que se muestran. */
export function kindsIn(category: VisualCategory): WidgetKind[] {
  return category === 'all' ? widgetKinds : widgetKinds.filter(kind => visualCatalog[kind].category === category);
}
export const metricLabels = {
  trips: 'Viajes', tonnes: 'Carga movilizada', containers: 'Contenedores', ontime: 'Arribos a tiempo',
  occupancy: 'Ocupación por peso', routes: 'Rutas', states: 'Estado de los viajes',
  fleet: 'Buques registrados', ports: 'Puertos registrados', cargo: 'Cargas registradas',
  alerts: 'Alertas activas', incidents: 'Incidentes registrados', quotes: 'Cotizaciones pendientes (Admin)',
  revenue: 'Ingresos operativos',
} as const;
export type WidgetMetric = keyof typeof metricLabels;
const sourceMetrics = ['fleet', 'ports', 'cargo', 'alerts', 'incidents', 'quotes', 'revenue'] as const;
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
export type WidgetPeriod = 'all' | '30' | '90';
export const widths = [2, 3, 4, 6, 8, 12] as const;
/** `none`: sin fondo ni borde (útil para títulos). */
export const backgroundLabels = { muted: 'Suave', accent: 'Azul suave', none: 'Sin fondo' } as const;
export type WidgetBackground = keyof typeof backgroundLabels;
export const textSizeLabels = { small: 'Pequeño', medium: 'Mediano', large: 'Grande', xlarge: 'Muy grande' } as const;
export type TextSize = keyof typeof textSizeLabels;
export const fontLabels = { sans: 'Sans (del sistema)', serif: 'Serif', mono: 'Monoespaciada' } as const;
export type TextFont = keyof typeof fontLabels;
export const maxTextLength = 160;
export const defaultText = 'Título';
export const heightLabels = { compact: 'Compacta', normal: 'Media', tall: 'Alta' } as const;
type WidgetHeight = keyof typeof heightLabels;
/**
 * Alto de cada nivel en «filas» del lienzo. La fila (`--row-unit` en el lienzo) crece con el ancho del lienzo,
 * así una tarjeta conserva su proporción en una portátil y en un monitor grande.
 */
export const heightRows: Record<WidgetHeight, number> = { compact: 1.15, normal: 2, tall: 3.45 };
const heightOrder = Object.keys(heightLabels) as WidgetHeight[];

/** Ancho válido (2, 3, 4, 6, 8 o 12 columnas) más cercano a un número de columnas arrastrado. */
export function nearestWidth(columns: number): BoardWidget['width'] {
  return widths.reduce((best, size) => Math.abs(size - columns) < Math.abs(best - columns) ? size : best);
}

/** Alto más cercano a una altura de contenido en píxeles, dada la fila actual del lienzo. */
export function nearestHeight(pixels: number, rowUnit: number): WidgetHeight {
  return heightOrder.reduce((best, height) =>
    Math.abs(heightRows[height] * rowUnit - pixels) < Math.abs(heightRows[best] * rowUnit - pixels) ? height : best);
}

/** Siguiente tamaño válido en un eje (teclado: Alt + Mayús + flechas); se queda en el extremo. */
export function stepSize(widget: Pick<BoardWidget, 'width' | 'height'>, axis: 'width' | 'height', delta: 1 | -1): Pick<BoardWidget, 'width' | 'height'> {
  if (axis === 'width') {
    const next = widths[widths.indexOf(widget.width) + delta];
    return { width: next ?? widget.width, height: widget.height };
  }
  return { width: widget.width, height: heightOrder[heightOrder.indexOf(widget.height) + delta] ?? widget.height };
}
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
  background?: WidgetBackground;
  kind: WidgetKind;
  metric: WidgetMetric;
  period: WidgetPeriod;
  width: typeof widths[number];
  height: WidgetHeight;
  kpiVariant?: KpiVariant;
  target?: number | null;
  groupMetrics?: WidgetMetric[];
  /** Solo en `text`: contenido y presentación. */
  text?: string;
  textSize?: TextSize;
  uppercase?: boolean;
  font?: TextFont;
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

/** Texto de una visualización `text`: no vacío y de hasta 160 caracteres. */
export function validText(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= maxTextLength;
}

export function validImageUrl(value?: string): boolean {
  if (!value || value.length > 2048 || !/^https:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

/** Título visible de una visualización: el mismo en editor, vista previa y visor de Gerencia. */
export function widgetLabel(widget: BoardWidget): string {
  if (widget.kind === 'image' || widget.kind === 'text') return kindLabels[widget.kind];
  if (widget.kind === 'kpi' && widget.kpiVariant === 'group') return kpiVariantLabels.group;
  return metricLabels[widget.metric];
}

export const maxBoardNameLength = 64;
/** Límite del backend (`PanelDto.widgets`). */
export const maxBoardWidgets = 40;

/** Valida el nombre de un tablero; `exceptId` excluye al propio tablero al renombrar. */
export function boardNameError(name: string, boards: readonly Board[], exceptId?: string): string {
  const value = name.trim();
  if (!value) return 'Escribe un nombre para el tablero.';
  if (value.length > maxBoardNameLength) return `El nombre no puede superar ${maxBoardNameLength} caracteres.`;
  const key = value.toLocaleLowerCase('es');
  return boards.some(board => board.id !== exceptId && board.name.toLocaleLowerCase('es') === key)
    ? 'Ya existe un tablero con ese nombre.' : '';
}

export function metricsFor(kind: WidgetKind): WidgetMetric[] {
  if (kind === 'image' || kind === 'text' || kind === 'map') return ['trips'];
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
  if (kind === 'text') return { ...widget, width: 12, height: 'compact', text: defaultText };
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

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const keyOf = <T extends object>(map: T, key: unknown): key is keyof T => typeof key === 'string' && Object.hasOwn(map, key);

function isWidget(value: unknown): value is BoardWidget {
  if (!isRecord(value)) return false;
  const { id, kind, metric, period, height, width } = value;
  const variant = value['kpiVariant'];
  const target = value['target'];
  const groupMetrics = value['groupMetrics'];
  return typeof id === 'string' && id.length > 0
    && (value['color'] === undefined || (typeof value['color'] === 'string' && /^#[0-9a-f]{6}$/i.test(value['color'])))
    && (value['background'] === undefined || keyOf(backgroundLabels, value['background']))
    && (kind !== 'text' || validText(value['text']))
    && (value['textSize'] === undefined || keyOf(textSizeLabels, value['textSize']))
    && (value['uppercase'] === undefined || typeof value['uppercase'] === 'boolean')
    && (value['font'] === undefined || keyOf(fontLabels, value['font']))
    && (kind !== 'image' || (typeof value['imageUrl'] === 'string' && validImageUrl(value['imageUrl'])))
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
