import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, RouterStateSnapshot, UrlTree } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../acceso/web-session.service';
import { requireClient } from './cliente.routes';

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/portal-cliente/envios' } as RouterStateSnapshot;

const evaluateGuard = () =>
  TestBed.runInInjectionContext(() => requireClient(route, state));

describe('requireClient', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  it('redirects non-client accounts without calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.inject(WebSessionService).start({
      accessToken: 'manager-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@example.test', rol: 'gerente' },
    });

    const result = await evaluateGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows a client only after the API confirms the role', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { rol: 'cliente' } }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);
    TestBed.inject(WebSessionService).start({
      accessToken: 'client-token',
      usuario: { nombre: 'Cliente', correo: 'cliente@example.test', rol: 'cliente' },
    });

    const result = await evaluateGuard();

    expect(result).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('expires the session when the API confirms a different role', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { rol: 'admin' } }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);
    const sessions = TestBed.inject(WebSessionService);
    sessions.start({
      accessToken: 'client-token',
      usuario: { nombre: 'Cliente', correo: 'cliente@example.test', rol: 'cliente' },
    });

    const result = await evaluateGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(sessions.session()).toBeNull();
  });
});
