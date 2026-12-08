import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { createBoard, makeWidget, type Board } from '../../shared/paneles/board-layout';
import { TablerosStore } from './tableros.store';

const ok = (data: unknown) => Response.json({ data });

function setup(boards: Board[], publications: unknown[] = []) {
  const fetch = vi.fn().mockResolvedValueOnce(ok({ boards, active: boards[0]?.id ?? '', publications }));
  vi.stubGlobal('fetch', fetch);
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.inject(WebSessionService).start({
    accessToken: 'admin-token', usuario: { id: 'admin-1', nombre: 'Admin', correo: 'admin@example.test', rol: 'admin' },
  });
  const store = TestBed.inject(TablerosStore);
  store.ensureLoaded();
  return { fetch, store };
}

const settle = () => new Promise(resolve => setTimeout(resolve));

describe('TablerosStore', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  it('agrupa varios cambios en un solo autoguardado', async () => {
    const board = createBoard('empty', 'Operación');
    const { fetch, store } = setup([board]);
    await settle();
    fetch.mockResolvedValue(ok({}));
    vi.useFakeTimers();

    store.setWidgets(board.id, [makeWidget('bar', 'trips')]);
    store.setWidgets(board.id, [makeWidget('line', 'tonnes')]);
    expect(store.saveState()).toBe('pending');
    await vi.runAllTimersAsync();

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetch.mock.calls[1][1].body).boards[0].widgets[0].kind).toBe('line');
    expect(store.saveState()).toBe('saved');
  });

  it('conserva el cambio si el guardado falla y permite reintentar', async () => {
    const board = createBoard('empty', 'Operación');
    const { fetch, store } = setup([board]);
    await settle();
    fetch.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(ok({}));

    store.setWidgets(board.id, [makeWidget('bar', 'trips')]);
    expect(await store.flush()).toBe(false);
    expect(store.saveState()).toBe('error');
    expect(store.board(board.id)?.widgets).toHaveLength(1);
    expect(await store.flush()).toBe(true);
  });

  it('no aplica una eliminación que el servidor rechaza y nunca elimina el último tablero', async () => {
    const first = createBoard('empty', 'Uno');
    const second = createBoard('empty', 'Dos');
    const { fetch, store } = setup([first, second]);
    await settle();
    fetch.mockResolvedValueOnce(new Response(null, { status: 500 })).mockResolvedValueOnce(ok({}));

    await expect(store.remove(first.id)).rejects.toThrow();
    expect(store.boards()).toHaveLength(2);
    await store.remove(first.id);
    expect(store.boards().map(board => board.name)).toEqual(['Dos']);
    expect(store.canRemove()).toBe(false);
    await expect(store.remove(second.id)).rejects.toThrow('Debe quedar al menos un tablero.');
  });

  it('distingue publicado de publicado con cambios', async () => {
    const board = { ...createBoard('empty', 'Flota'), widgets: [makeWidget('bar', 'trips')] };
    const { store } = setup([board], [{ board, recipient: '*' }]);
    await settle();

    expect(store.status(store.board(board.id)!)).toBe('published');
    vi.useFakeTimers();
    store.setWidgets(board.id, []);
    expect(store.status(store.board(board.id)!)).toBe('changed');
  });
});
