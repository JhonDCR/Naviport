import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { BoardFilters } from './board-filters.component';
import { BoardGridComponent, reorderIds, visualDragType, type WidgetInsert, type WidgetResize } from './board-grid.component';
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
  fixture.componentRef.setInput('widgets', [makeWidget('bar', 'trips'), makeWidget('kpi', 'tonnes')]);
  fixture.componentRef.setInput('trips', []);
  fixture.componentRef.setInput('filters', new BoardFilters());
  fixture.componentRef.setInput('editable', editable);
  const inserted: WidgetInsert[] = [];
  const resized: WidgetResize[] = [];
  fixture.componentInstance.insertWidget.subscribe(value => inserted.push(value));
  fixture.componentInstance.resizeWidget.subscribe(value => resized.push(value));
  return { grid: fixture.componentInstance, inserted, resized };
}

describe('BoardGridComponent: soltar desde el catálogo', () => {
  it('inserta antes de la tarjeta destino o al final del lienzo', () => {
    const { grid, inserted } = setup(true);
    grid.onDrop(dropEvent('text'), 1);
    grid.onGridDrop(dropEvent('line'));
    expect(inserted).toEqual([{ kind: 'text', index: 1 }, { kind: 'line', index: 2 }]);
    expect(grid.dropIndex()).toBeNull();
  });

  it('ignora tipos desconocidos y no acepta nada en modo lectura', () => {
    const editable = setup(true);
    editable.grid.onGridDrop(dropEvent('iframe'));
    expect(editable.inserted).toEqual([]);

    const readOnly = setup(false);
    readOnly.grid.onGridDrop(dropEvent('text'));
    expect(readOnly.inserted).toEqual([]);
  });
});

function key(key: string, modifiers: Partial<KeyboardEvent> = {}): KeyboardEvent {
  const target = {};
  return { key, target, currentTarget: target, preventDefault: () => undefined, ...modifiers } as unknown as KeyboardEvent;
}

describe('reorderIds', () => {
  const order = ['a', 'b', 'c', 'd'];
  it('coloca la tarjeta antes o después del destino, o al final', () => {
    expect(reorderIds(order, 'a', 'c', false)).toEqual(['b', 'a', 'c', 'd']);
    expect(reorderIds(order, 'a', 'c', true)).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderIds(order, 'd', 'a', false)).toEqual(['d', 'a', 'b', 'c']);
    expect(reorderIds(order, 'b', null, true)).toEqual(['a', 'c', 'd', 'b']);
  });

  it('devuelve el mismo arreglo si la posición no cambia', () => {
    expect(reorderIds(order, 'b', 'b', true)).toBe(order);
    expect(reorderIds(order, 'b', 'c', false)).toBe(order);
    expect(reorderIds(order, 'b', 'a', true)).toBe(order);
  });
});

describe('BoardGridComponent: teclado y redimensionado', () => {
  it('Enter abre la edición y Supr quita; en lectura no hace nada', () => {
    const { grid } = setup(true);
    const [bar] = grid.widgets();
    const edited: string[] = [];
    const removed: string[] = [];
    grid.editWidget.subscribe(id => edited.push(id));
    grid.removeWidget.subscribe(id => removed.push(id));
    grid.onKeydown(key('Enter'), bar, 0);
    grid.onKeydown(key('Delete'), bar, 0);
    expect(edited).toEqual([bar.id]);
    expect(removed).toEqual([bar.id]);

    const readOnly = setup(false);
    const ignored: string[] = [];
    readOnly.grid.editWidget.subscribe(id => ignored.push(id));
    readOnly.grid.onKeydown(key('Enter'), bar, 0);
    expect(ignored).toEqual([]);
  });

  it('cambia el tamaño con Alt + Mayús + flechas y no emite si ya está en el extremo', () => {
    const { grid, resized } = setup(true);
    const [bar] = grid.widgets();
    const resize = (name: string) => key(name, { altKey: true, shiftKey: true });
    grid.onKeydown(resize('ArrowRight'), bar, 0);
    grid.onKeydown(resize('ArrowDown'), bar, 0);
    grid.onKeydown(resize('ArrowRight'), { ...bar, width: 12 }, 0);
    expect(resized).toEqual([{ id: bar.id, width: 8, height: 'normal' }, { id: bar.id, width: 6, height: 'tall' }]);
  });
});
