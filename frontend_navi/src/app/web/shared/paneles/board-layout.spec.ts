import { describe, expect, it } from 'vitest';
import { createBoard, isSourceMetric, makeWidget, metricsFor, targetFor } from './board-layout';

describe('Plantillas y widgets de paneles', () => {
  it('crea tableros con widgets válidos para las plantillas predefinidas y vacío para empty', () => {
    const operation = createBoard('operation', 'Operación');
    expect(operation.name).toBe('Operación');
    expect(operation.template).toBe('operation');
    expect(operation.widgets.length).toBeGreaterThan(0);
    expect(new Set(operation.widgets.map((widget) => widget.id)).size).toBe(operation.widgets.length);

    const empty = createBoard('empty', 'En blanco');
    expect(empty.widgets).toEqual([]);
  });

  it('inicializa KPI con variante de tendencia y meta por defecto cuando aplica', () => {
    const ontimeKpi = makeWidget('kpi', 'ontime', 3);
    expect(ontimeKpi.height).toBe('compact');
    expect(ontimeKpi.kpiVariant).toBe('trend');
    expect(ontimeKpi.target).toBe(95);
    expect(ontimeKpi.groupMetrics).toEqual(['ontime']);
    expect(targetFor(ontimeKpi)).toBe(95);

    const tripsKpi = makeWidget('kpi', 'trips', 3);
    expect(targetFor(tripsKpi)).toBeNull();
  });

  it('expone las métricas compatibles según el tipo de visualización', () => {
    expect(metricsFor('map')).toEqual(['trips']);
    expect(metricsFor('gauge')).toEqual(['occupancy', 'ontime']);
    expect(isSourceMetric('fleet')).toBe(true);
    expect(isSourceMetric('trips')).toBe(false);
  });
});
