import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../acceso/web-session.service';
import { requireAdmin } from './admin.guard';

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/admin/tableros' } as RouterStateSnapshot;

const evaluateGuard = () =>
  TestBed.runInInjectionContext(() => requireAdmin(route, state));

describe('requireAdmin', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    sessionStorage.clear();
  });

  it('sends an account of another web role back to its own area without calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    TestBed.inject(WebSessionService).start({
      accessToken: 'manager-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@example.test', rol: 'gerente' },
    });

    const result = await evaluateGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/gerente/dashboard');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks for sign-in when there is no web session', async () => {
    const result = await evaluateGuard();

    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/servicios?acceso=login&destino=%2Fadmin%2Ftableros');
  });

  it('allows an admin only after the API confirms the role', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { rol: 'admin' } }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);
    TestBed.inject(WebSessionService).start({
      accessToken: 'admin-token',
      usuario: { nombre: 'Admin', correo: 'admin@example.test', rol: 'admin' },
    });

    const result = await evaluateGuard();

    expect(result).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('reuses a recent confirmation instead of calling the API on every navigation', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: { rol: 'admin' } }));
    vi.stubGlobal('fetch', fetchMock);
    TestBed.inject(WebSessionService).start({
      accessToken: 'admin-token',
      usuario: { nombre: 'Admin', correo: 'admin@example.test', rol: 'admin' },
    });

    expect(await evaluateGuard()).toBe(true);
    expect(await evaluateGuard()).toBe(true);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('expires the session when the API confirms a different role', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { rol: 'gerente' } }),
    } as Response);
    vi.stubGlobal('fetch', fetchMock);
    const sessions = TestBed.inject(WebSessionService);
    sessions.start({
      accessToken: 'admin-token',
      usuario: { nombre: 'Admin', correo: 'admin@example.test', rol: 'admin' },
    });

    const result = await evaluateGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(sessions.session()).toBeNull();
  });
});
