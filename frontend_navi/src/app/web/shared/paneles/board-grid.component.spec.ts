import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BoardFilters } from './board-filters.component';
import { BoardGridComponent, visualDragType, type WidgetInsert, type WidgetPlace } from './board-grid.component';
import { makeWidget } from './board-layout';

function dropEvent(kind: string): DragEvent {
  const data: Record<string, string> = { [visualDragType]: kind };
  return {
    dataTransfer: { types: Object.keys(data), getData: (type: string) => data[type] ?? '', dropEffect: 'none' },
    preventDefault: () => undefined,
    stopPropagation: () => undefined,
  } as unknown as DragEvent;
}

function setup(editable: boolean) {
  const fixture = TestBed.createComponent(BoardGridComponent);
  fixture.componentRef.setInput('widgets', [{ ...makeWidget('bar', 'trips'), x: 0, y: 0 }, { ...makeWidget('kpi', 'tonnes'), x: 6, y: 0 }]);
  fixture.componentRef.setInput('trips', []);
  fixture.componentRef.setInput('filters', new BoardFilters());
  fixture.componentRef.setInput('editable', editable);
  const inserted: WidgetInsert[] = [];
  const placed: WidgetPlace[] = [];
  fixture.componentInstance.insertWidget.subscribe(value => inserted.push(value));
  fixture.componentInstance.placeWidget.subscribe(value => placed.push(value));
  return { grid: fixture.componentInstance, inserted, placed };
}

describe('BoardGridComponent: soltar desde el catálogo', () => {
  it('inserta en el hueco marcado o debajo del contenido', () => {
    const { grid, inserted } = setup(true);
    grid.target.set({ id: '', x: 0, y: 6, width: 6, height: 'normal', mode: 'insert' });
    grid.onGridDrop(dropEvent('kpi'));
    grid.onGridDrop(dropEvent('line'));
    expect(inserted).toEqual([{ kind: 'kpi', x: 0, y: 6 }, { kind: 'line', x: 0, y: 4 }]);
    expect(grid.target()).toBeNull();
  });

  it('ignora tipos desconocidos y no acepta nada en modo lectura', () => {
    const editable = setup(true);
    editable.grid.onGridDrop(dropEvent('iframe'));
    expect(editable.inserted).toEqual([]);

    const readOnly = setup(false);
    readOnly.grid.onGridDrop(dropEvent('kpi'));
    expect(readOnly.inserted).toEqual([]);
  });
});

function key(key: string, modifiers: Partial<KeyboardEvent> = {}): KeyboardEvent {
  const target = {};
  return { key, target, currentTarget: target, preventDefault: () => undefined, ...modifiers } as unknown as KeyboardEvent;
}

describe('BoardGridComponent: teclado y redimensionado', () => {
  it('Enter abre la edición y Supr quita; en lectura no hace nada', () => {
    const { grid } = setup(true);
    const [bar] = grid.widgets();
    const edited: string[] = [];
    const removed: string[] = [];
    grid.editWidget.subscribe(id => edited.push(id));
    grid.removeWidget.subscribe(id => removed.push(id));
    grid.onKeydown(key('Enter'), bar);
    grid.onKeydown(key('Delete'), bar);
    expect(edited).toEqual([bar.id]);
    expect(removed).toEqual([bar.id]);

    const readOnly = setup(false);
    const ignored: string[] = [];
    readOnly.grid.editWidget.subscribe(id => ignored.push(id));
    readOnly.grid.onKeydown(key('Enter'), bar);
    expect(ignored).toEqual([]);
  });

  it('cambia el tamaño o mueve con el teclado sin pisar a las demás', () => {
    const { grid, placed } = setup(true);
    const [bar] = grid.widgets();
    grid.onKeydown(key('ArrowDown', { altKey: true, shiftKey: true }), bar);
    // Crecer a la derecha chocaría con el KPI de la columna 6.
    grid.onKeydown(key('ArrowRight', { altKey: true, shiftKey: true }), bar);
    grid.onKeydown(key('ArrowDown', { altKey: true }), bar);
    expect(placed).toEqual([
      { id: bar.id, x: 0, y: 0, width: 6, height: 'tall' },
      { id: bar.id, x: 0, y: 1, width: 6, height: 'normal' },
    ]);
  });
});
