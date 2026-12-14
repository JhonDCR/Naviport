import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireMobileClient, requireMobileOperator } from './mobile-auth.guard';
import { NaviportApiService } from './naviport-api.service';

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/cliente/inicio' } as RouterStateSnapshot;

describe('mobile-auth.guard', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('redirects unauthenticated mobile users to /login-movil on web preview', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => requireMobileClient(route, state));

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login-movil');
  });

  it('redirects unauthenticated mobile users to /login on native platform', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const router = TestBed.inject(Router);

    const result = TestBed.runInInjectionContext(() => requireMobileOperator(route, state));

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login');
  });

  it('allows matching role and redirects mismatched roles to their home route', () => {
    const api = TestBed.inject(NaviportApiService);
    const router = TestBed.inject(Router);

    api.setSession('tok-client', { id: '1', rol: 'cliente', nombre: 'Acme', correo: 'a@b.ec' });
    expect(TestBed.runInInjectionContext(() => requireMobileClient(route, state))).toBe(true);

    const clientAsOp = TestBed.runInInjectionContext(() => requireMobileOperator(route, state));
    expect(router.serializeUrl(clientAsOp as UrlTree)).toBe('/cliente/inicio');

    api.setSession('tok-op', { id: '2', rol: 'operador', nombre: 'Op', correo: 'op@b.ec' });
    expect(TestBed.runInInjectionContext(() => requireMobileOperator(route, state))).toBe(true);

    const opAsClient = TestBed.runInInjectionContext(() => requireMobileClient(route, state));
    expect(router.serializeUrl(opAsClient as UrlTree)).toBe('/operador/inicio');

    api.setSession('tok-ger', { id: '3', rol: 'gerente', nombre: 'Ger', correo: 'g@b.ec' });
    const gerAsClient = TestBed.runInInjectionContext(() => requireMobileClient(route, state));
    expect(router.serializeUrl(gerAsClient as UrlTree)).toBe('/gerente/dashboard');

    api.setSession('tok-adm', { id: '4', rol: 'admin', nombre: 'Adm', correo: 'ad@b.ec' });
    const admAsOp = TestBed.runInInjectionContext(() => requireMobileOperator(route, state));
    expect(router.serializeUrl(admAsOp as UrlTree)).toBe('/admin/buques');
  });

  it('falls back to sessionStorage naviport.web-session when localStorage is empty', () => {
    sessionStorage.setItem(
      'naviport.web-session',
      JSON.stringify({
        accessToken: 'web-tok',
        usuario: { id: '9', rol: 'cliente', nombre: 'Web Client', correo: 'w@b.ec' },
      }),
    );

    expect(TestBed.runInInjectionContext(() => requireMobileClient(route, state))).toBe(true);
  });
});
