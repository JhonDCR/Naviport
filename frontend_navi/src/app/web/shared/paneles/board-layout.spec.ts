import { describe, expect, it } from 'vitest';
import { placeAll } from './board-placement';
import { boardNameError, createBoard, isBoard, isSourceMetric, kindsIn, makeWidget, maxBoardNameLength, metricsFor, nearestHeight, nearestWidth, stepSize, targetFor, selectableMetrics, widgetKinds, widgetLabel } from './board-layout';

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

  it('las plantillas traen un diseño fijo sin choques ni salidas del lienzo', () => {
    for (const template of ['operation', 'fleet', 'commercial', 'executive', 'capacity', 'routes'] as const) {
      const board = createBoard(template, template);
      expect(isBoard(board)).toBe(true);
      expect(board.widgets.every(widget => widget.x !== undefined && widget.y !== undefined)).toBe(true);
      expect([...placeAll(board.widgets).entries()].every(([id, cell]) => {
        const widget = board.widgets.find(item => item.id === id);
        return cell.x === widget?.x && cell.y === widget.y;
      })).toBe(true);
    }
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

  it('no ofrece «Cotizaciones» al elegir datos, pero conserva la ya elegida y la sigue aceptando', () => {
    expect(selectableMetrics('kpi')).not.toContain('quotes');
    expect(selectableMetrics('kpi', ['quotes'])).toContain('quotes');
    expect(isBoard({ id: 'b1', name: 'Tablero', template: 'empty', widgets: [makeWidget('kpi', 'quotes')] })).toBe(true);
  });

  it('usa el título propio y vuelve al de la métrica si queda vacío', () => {
    expect(widgetLabel({ ...makeWidget('bar', 'tonnes'), title: 'Carga por mes' })).toBe('Carga por mes');
    expect(widgetLabel({ ...makeWidget('bar', 'tonnes'), title: '  ' })).toBe('Carga movilizada');
  });

  it('admite título, paleta y capa de mapa con los valores del backend', () => {
    const map = makeWidget('map', 'trips');
    const board = { id: 'b1', name: 'Tablero', template: 'empty', widgets: [{ ...map, title: 'Flota', mapStyle: 'satellite' }] };
    expect(isBoard(board)).toBe(true);
    expect(isBoard({ ...board, widgets: [{ ...map, mapStyle: 'night' }] })).toBe(false);
    expect(isBoard({ ...board, widgets: [{ ...map, palette: 'rainbow' }] })).toBe(false);
    expect(isBoard({ ...board, widgets: [{ ...map, title: 'x'.repeat(61) }] })).toBe(false);
  });

  it('no admite textos ni el fondo «Sin fondo», que el backend rechaza', () => {
    const bar = makeWidget('bar', 'trips');
    const board = { id: 'b1', name: 'Tablero', template: 'empty', widgets: [bar] };
    expect(isBoard(board)).toBe(true);
    expect(isBoard({ ...board, widgets: [{ ...bar, kind: 'text', text: 'Título' }] })).toBe(false);
    expect(isBoard({ ...board, widgets: [{ ...bar, background: 'none' }] })).toBe(false);
  });

  it('cada tipo pertenece a una sola categoría del catálogo', () => {
    const categorized = (['kpi', 'trend', 'comparison', 'composition', 'operation', 'content'] as const).flatMap(kindsIn);
    expect([...categorized].sort()).toEqual([...widgetKinds].sort());
    expect(kindsIn('content')).toEqual(['image']);
  });
});

describe('tamaños del lienzo', () => {
  it('ajusta el ancho arrastrado al ancho válido más cercano', () => {
    expect(nearestWidth(0.4)).toBe(2);
    expect(nearestWidth(4.9)).toBe(4);
    expect(nearestWidth(5.2)).toBe(6);
    expect(nearestWidth(9.9)).toBe(8);
    expect(nearestWidth(11)).toBe(12);
    expect(nearestWidth(30)).toBe(12);
  });

  it('ajusta el alto en píxeles al nivel más cercano según la fila del lienzo', () => {
    expect(nearestHeight(150, 60, 16)).toBe('compact');
    expect(nearestHeight(290, 60, 16)).toBe('normal');
    expect(nearestHeight(460, 60, 16)).toBe('tall');
    expect(nearestHeight(460, 100, 16)).toBe('normal');
  });

  it('avanza un paso por eje y se queda en los extremos', () => {
    const widget = makeWidget('bar', 'trips');
    expect(stepSize(widget, 'width', 1)).toEqual({ width: 8, height: 'normal' });
    expect(stepSize({ width: 12, height: 'tall' }, 'width', 1)).toEqual({ width: 12, height: 'tall' });
    expect(stepSize({ width: 2, height: 'compact' }, 'height', -1)).toEqual({ width: 2, height: 'compact' });
    expect(stepSize(widget, 'height', 1)).toEqual({ width: 6, height: 'tall' });
  });
});
