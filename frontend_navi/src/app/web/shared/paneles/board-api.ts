import { readWebData, webRequest } from '../api/web-api';
import type { Board, BoardLayout } from './board-layout';

export class BoardApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'BoardApiError';
  }
}

async function request<T>(path: string, token: string, options: { signal?: AbortSignal; body?: unknown } = {}): Promise<T> {
  const response = await webRequest('paneles/' + path, {
    token, signal: options.signal, body: options.body, method: options.body === undefined ? 'GET' : 'PUT',
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new BoardApiError(
      typeof payload?.message === 'string' ? payload.message : 'No se pudo completar la operación.',
      response.status,
    );
  }
  return await readWebData(response) as T;
}

export const loadDrafts = (token: string, signal: AbortSignal) => request<BoardLayout>('borradores', token, { signal });
export const saveDrafts = (token: string, body: BoardLayout, signal?: AbortSignal) => request<BoardLayout>('borradores', token, { body, signal });
export const publishDraft = (token: string, id: string, recipient: string, signal?: AbortSignal, snapshot?: Board) =>
  request<{ id: string }>(encodeURIComponent(id) + '/publicacion', token, { body: { recipient, snapshot }, signal });
export const loadAssigned = (token: string, signal: AbortSignal) => request<Board[]>('asignados', token, { signal });
