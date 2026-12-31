import { describe, expect, it } from 'vitest';
import { makeWidget, type BoardWidget } from './board-layout';
import { placeAll, placeWidget, withCells } from './board-placement';

const at = (widget: BoardWidget, x: number, y: number): BoardWidget => ({ ...widget, x, y });

describe('board-placement', () => {
  it('respeta las posiciones guardadas y los huecos libres', () => {
    const a = at(makeWidget('kpi', 'tonnes', 3), 9, 10);
    const b = at(makeWidget('bar', 'trips', 6), 0, 0);
    const cells = placeAll([a, b]);
    expect(cells.get(a.id)).toEqual({ x: 9, y: 10 });
    expect(cells.get(b.id)).toEqual({ x: 0, y: 0 });
  });

  it('ubica por orden los tableros anteriores sin posiciones', () => {
    const widgets = [makeWidget('kpi', 'tonnes', 6), makeWidget('kpi', 'trips', 6), makeWidget('bar', 'trips', 12)];
    expect([...placeAll(widgets).values()]).toEqual([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 0, y: 2 }]);
  });

  it('mueve solo la tarjeta tocada y la deja en el hueco libre más cercano', () => {
    const a = at(makeWidget('bar', 'trips', 6), 0, 0);
    const b = at(makeWidget('bar', 'routes', 6), 6, 0);
    const moved = placeWidget([a, b], a, { x: 5, y: 1 });
    const byId = new Map(moved.map(widget => [widget.id, widget]));
    expect(byId.get(b.id)).toMatchObject({ x: 6, y: 0 });
    const cell = byId.get(a.id);
    expect(cell?.x === 0 && cell.y === 0 || (cell?.y ?? 0) >= 4).toBe(true);
    expect(placeWidget([a, b], a, { x: 0, y: 9 }).find(widget => widget.id === a.id)).toMatchObject({ x: 0, y: 9 });
  });

  it('en un tablero sin posiciones guardadas, mover una tarjeta no reacomoda las demás', () => {
    const widgets = [makeWidget('bar', 'trips', 6), makeWidget('kpi', 'trips', 6), makeWidget('bar', 'routes', 12)];
    const before = placeAll(widgets);
    const moved = placeWidget(widgets, widgets[0], { x: 0, y: 20 });
    for (const widget of moved.slice(0, -1)) expect({ x: widget.x, y: widget.y }).toEqual(before.get(widget.id));
  });

  it('acepta dejar dos tarjetas del mismo tamaño lado a lado o una debajo de otra', () => {
    const a = at(makeWidget('kpi', 'tonnes', 3), 0, 0);
    const b = at(makeWidget('kpi', 'trips', 3), 6, 0);
    const beside = placeWidget([a, b], b, { x: 3, y: 0 }).find(widget => widget.id === b.id);
    expect(beside).toMatchObject({ x: 3, y: 0 });
    const below = placeWidget([a, b], b, { x: 0, y: 2 }).find(widget => widget.id === b.id);
    expect(below).toMatchObject({ x: 0, y: 2 });
  });

  it('ordena por filas para la lectura', () => {
    const a = at(makeWidget('kpi', 'tonnes', 3), 6, 4);
    const b = at(makeWidget('kpi', 'trips', 3), 0, 4);
    const c = at(makeWidget('bar', 'trips', 12), 0, 0);
    expect(withCells([a, b, c]).map(widget => widget.id)).toEqual([c.id, b.id, a.id]);
  });
});
