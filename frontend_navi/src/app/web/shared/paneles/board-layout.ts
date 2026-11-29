export const kindLabels = {
  kpi: 'Indicador', line: 'Línea', area: 'Área', bar: 'Barras', stacked: 'Barras apiladas', pie: 'Torta', donut: 'Anillo',
  funnel: 'Embudo', heatmap: 'Mapa de calor', gauge: 'Medidor', table: 'Tabla', map: 'Mapa de buques',
} as const;
export const metricLabels = {
  trips: 'Viajes', tonnes: 'Carga movilizada', containers: 'Contenedores', ontime: 'Arribos a tiempo',
  occupancy: 'Ocupación por peso', routes: 'Rutas', states: 'Estado de los viajes',
} as const;
export type WidgetKind = keyof typeof kindLabels;
export type WidgetMetric = keyof typeof metricLabels;
export type WidgetPeriod = 'all' | '30' | '90';
export const widths = [3, 4, 6, 8, 12] as const;
export const heightLabels = { compact: 'Compacta', normal: 'Media', tall: 'Alta' } as const;
export const periodLabels = { all: 'Todo el intervalo', '30': 'Últimos 30 días', '90': 'Últimos 90 días' } as const;
export const templateLabels = { operation: 'Operación', capacity: 'Capacidad', routes: 'Rutas', empty: 'En blanco' } as const;
export type BoardTemplate = keyof typeof templateLabels;
export interface BoardWidget {
  id: string;
  kind: WidgetKind;
  metric: WidgetMetric;
  period: WidgetPeriod;
  color: string;
  width: typeof widths[number];
  height: keyof typeof heightLabels;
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
  if (kind === 'gauge') return ['occupancy', 'ontime'];
  if (kind === 'funnel') return ['trips', 'tonnes', 'containers'];
  if (kind === 'stacked') return ['trips', 'tonnes', 'containers'];
  if (kind === 'donut' || kind === 'pie') return ['states', 'routes', 'trips', 'tonnes', 'containers'];
  if (kind === 'kpi') return ['trips', 'tonnes', 'containers', 'ontime', 'occupancy'];
  return Object.keys(metricLabels) as WidgetMetric[];
}

export function makeWidget(kind: WidgetKind, metric: WidgetMetric, width: BoardWidget['width'] = 6): BoardWidget {
  return { id: crypto.randomUUID(), kind, metric, width, period: 'all', height: kind === 'kpi' ? 'compact' : 'normal', color: '#005cff' };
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
  const { id, kind, metric, period, height, width, color } = value;
  return typeof id === 'string' && id.length > 0
    && keyOf(kindLabels, kind) && keyOf(metricLabels, metric) && metricsFor(kind).includes(metric)
    && keyOf(periodLabels, period) && keyOf(heightLabels, height) && widths.some((size) => size === width)
    && typeof color === 'string' && /^#[\da-f]{6}$/i.test(color);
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
