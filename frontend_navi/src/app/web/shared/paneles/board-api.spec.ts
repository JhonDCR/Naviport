import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardApiError, loadAssigned, loadDrafts } from './board-api';

/** Visualización tal como la devuelve MongoDB: los opcionales vacíos llegan como `null`. */
const storedWidget = {
  id: 'w1', kind: 'kpi', imageUrl: null, metric: 'containers', period: 'all', color: null, background: null,
  width: 3, height: 'compact', kpiVariant: null, target: null, groupMetrics: null,
};
const storedBoard = { id: 'b1', name: 'Operación', template: 'operation', widgets: [storedWidget] };

function respond(data: unknown): void {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, data }), { status: 200 })));
}

describe('board-api', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('acepta borradores con opcionales en null y los trata como ausentes', async () => {
    respond({ boards: [storedBoard], active: 'b1', publications: [{ board: storedBoard, recipient: '*' }] });

    const { layout, publications } = await loadDrafts('token', new AbortController().signal);
    const widget = layout.boards[0].widgets[0];

    expect(layout.active).toBe('b1');
    expect(widget).not.toHaveProperty('color');
    expect(widget).not.toHaveProperty('groupMetrics');
    expect(widget.target).toBeNull();
    expect(publications).toEqual([{ board: layout.boards[0], recipient: '*' }]);
  });

  it('rechaza el conjunto si un tablero no cumple el contrato', async () => {
    respond({ boards: [{ ...storedBoard, widgets: [{ ...storedWidget, color: 'azul' }] }], active: 'b1' });

    await expect(loadDrafts('token', new AbortController().signal)).rejects.toBeInstanceOf(BoardApiError);
  });

  it('quita los textos y el fondo «Sin fondo» de versiones anteriores y cuenta los textos', async () => {
    const legacyText = { ...storedWidget, id: 'w2', kind: 'text', metric: 'trips', text: 'Resumen', font: 'serif', width: 12 };
    respond({ boards: [{ ...storedBoard, widgets: [{ ...storedWidget, background: 'none' }, legacyText] }], active: 'b1' });

    const { layout, removedTexts } = await loadDrafts('token', new AbortController().signal);

    expect(removedTexts).toBe(1);
    expect(layout.boards[0].widgets.map(widget => widget.id)).toEqual(['w1']);
    expect(layout.boards[0].widgets[0]).not.toHaveProperty('background');
  });

  it('normaliza los tableros asignados y omite los inválidos', async () => {
    respond([storedBoard, { ...storedBoard, id: 'b2', template: 'otro' }]);

    const boards = await loadAssigned('token', new AbortController().signal);

    expect(boards.map(board => board.id)).toEqual(['b1']);
  });
});
