import { readWebData, webRequest } from '../api/web-api';
import type { Board, BoardLayout } from './board-layout';

async function request<T>(path: string, token: string, options: { signal?: AbortSignal; body?: unknown } = {}): Promise<T> {
  const response = await webRequest('paneles/' + path, {
    token, signal: options.signal, body: options.body, method: options.body === undefined ? 'GET' : 'PUT',
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(typeof payload?.message === 'string' ? payload.message : 'No se pudo completar la operación.');
  }
  return await readWebData(response) as T;
}

export const loadDrafts = (token: string, signal: AbortSignal) => request<BoardLayout>('borradores', token, { signal });
function boardForSave(board: Board): Board {
  return {
    ...board,
    widgets: board.widgets.map(widget => {
      const { imageUrl, ...fields } = widget;
      return imageUrl == null ? fields : widget;
    }),
  };
}

export const saveDrafts = (token: string, layout: BoardLayout, signal?: AbortSignal) =>
  request<BoardLayout>('borradores', token, { body: { ...layout, boards: layout.boards.map(boardForSave) }, signal });
export const publishDraft = (token: string, id: string, recipient: string, signal?: AbortSignal, snapshot?: Board) =>
  request<{ id: string }>(encodeURIComponent(id) + '/publicacion', token, { body: { recipient, snapshot: snapshot && boardForSave(snapshot) }, signal });
export const loadAssigned = (token: string, signal: AbortSignal) => request<Board[]>('asignados', token, { signal });
