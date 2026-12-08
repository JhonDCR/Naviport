import { describe, expect, it } from 'vitest';
import { boardNameError, createBoard, isSourceMetric, makeWidget, maxBoardNameLength, metricsFor, targetFor, widgetLabel } from './board-layout';

describe('Plantillas y visualizaciones de tableros', () => {
  it('crea tableros con visualizaciones válidas para las plantillas predefinidas y vacío para empty', () => {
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

  it('valida nombre obligatorio, longitud y duplicados sin distinguir mayúsculas', () => {
    const boards = [createBoard('empty', 'Operación')];
    expect(boardNameError('   ', boards)).toBe('Escribe un nombre para el tablero.');
    expect(boardNameError('x'.repeat(maxBoardNameLength + 1), boards)).toContain(String(maxBoardNameLength));
    expect(boardNameError('OPERACIÓN', boards)).toBe('Ya existe un tablero con ese nombre.');
    expect(boardNameError('Operación', boards, boards[0].id)).toBe('');
    expect(boardNameError('Flota', boards)).toBe('');
  });

  it('nombra igual una visualización en editor y visor', () => {
    expect(widgetLabel(makeWidget('bar', 'tonnes'))).toBe('Carga movilizada');
    expect(widgetLabel({ ...makeWidget('kpi', 'trips'), kpiVariant: 'group' })).toBe('Grupo de tarjetas');
    expect(widgetLabel(makeWidget('image', 'trips'))).toBe('Imagen');
  });
});
