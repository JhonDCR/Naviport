import { describe, expect, it } from 'vitest';
import { makeWidget, type BoardWidget } from '../../../shared/paneles/board-layout';
import { WidgetHistory } from './widget-history';

const version = (count: number): BoardWidget[] => Array.from({ length: count }, () => makeWidget('bar', 'trips'));

describe('WidgetHistory', () => {
  it('deshace y rehace en orden', () => {
    const history = new WidgetHistory();
    const [v0, v1, v2] = [version(0), version(1), version(2)];
    history.record(v0);
    history.record(v1);

    expect(history.undo(v2)).toBe(v1);
    expect(history.undo(v1)).toBe(v0);
    expect(history.canUndo()).toBe(false);
    expect(history.redo(v0)).toBe(v1);
    expect(history.canRedo()).toBe(true);
  });

  it('un cambio nuevo descarta lo rehacible y el historial se limita a 30 pasos', () => {
    const history = new WidgetHistory();
    history.record(version(0));
    history.undo(version(1));
    history.record(version(2));
    expect(history.canRedo()).toBe(false);

    for (let step = 0; step < 40; step++) history.record(version(1));
    let undone = 0;
    while (history.undo(version(1))) undone++;
    expect(undone).toBe(30);
  });
});
