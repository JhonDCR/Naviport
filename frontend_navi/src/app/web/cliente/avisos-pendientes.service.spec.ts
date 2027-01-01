import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../acceso/web-session.service';
import { AvisosPendientes } from './avisos-pendientes.service';

const lista = [
  { id: '1', titulo: 'A', mensaje: '', fecha: '2026-12-01T00:00:00Z', leida: false },
  { id: '2', titulo: 'B', mensaje: '', fecha: '2026-12-02T00:00:00Z', leida: false },
];

describe('AvisosPendientes', () => {
  let store: AvisosPendientes;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: WebSessionService, useValue: { session: signal({ accessToken: 't' }) } }] });
    store = TestBed.inject(AvisosPendientes);
    store.publicar(lista);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('ordena del más reciente al más antiguo y cuenta los no leídos', () => {
    expect(store.avisos()?.map(({ id }) => id)).toEqual(['2', '1']);
    expect(store.count()).toBe(2);
  });

  it('marca al instante y lo deshace si el servidor falla', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 500 })));
    const marcando = store.leer(lista[0]);
    expect(store.count()).toBe(1);
    await marcando;
    expect(store.count()).toBe(2);
    expect(store.error()).not.toBe('');
  });

  it('una consulta que salió antes de marcar no devuelve el aviso a sin leer', async () => {
    let responder: (value: unknown) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn((_url: string, { method }: { method?: string }) => method === 'PATCH'
      ? Promise.resolve({ ok: true, status: 200 }) : new Promise(resolve => { responder = resolve; })));
    const consulta = store.load();
    await store.leerTodos();
    responder({ ok: true, status: 200, json: async () => ({ data: lista }) });
    await consulta;
    expect(store.count()).toBe(0);
  });
});
