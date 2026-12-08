import { metricLabels, metricsFor, type WidgetKind } from '../../shared/paneles/board-layout';

export interface BoardDataField {
  label: string;
  type: 'dimensión' | 'métrica';
  kinds: readonly WidgetKind[];
}

export const boardDataFields: readonly BoardDataField[] = [
  { label: 'Ruta', type: 'dimensión', kinds: ['bar', 'pie', 'donut', 'map', 'table'] },
  { label: 'Puerto', type: 'dimensión', kinds: ['map', 'table'] },
  { label: 'Fecha', type: 'dimensión', kinds: ['line', 'area', 'bar', 'table', 'gantt'] },
  { label: 'Estado del viaje', type: 'dimensión', kinds: ['bar', 'pie', 'donut', 'table'] },
  ...(['trips', 'containers', 'tonnes', 'ontime', 'occupancy'] as const).map(metric => ({
    label: metricLabels[metric], type: 'métrica' as const,
    kinds: (['bar', 'line', 'pie', 'donut', 'kpi', 'table'] as WidgetKind[]).filter(kind => metricsFor(kind).includes(metric)),
  })),
];

export const boardDataRules = {
  allowed: [
    'Barras: comparar rutas, estados o periodos.',
    'Circular: mostrar partes de un total por ruta o estado.',
    'Líneas: seguir una métrica a lo largo del tiempo.',
    'Filtrar viajes por fecha, ruta y estado.',
  ],
  unavailable: [
    'Imágenes por URL HTTPS. La carga de archivos locales está pendiente.',
    'El mapa solo muestra viajes con coordenadas registradas.',
    'No se puede trazar una línea temporal sin fecha de viaje.',
  ],
} as const;
