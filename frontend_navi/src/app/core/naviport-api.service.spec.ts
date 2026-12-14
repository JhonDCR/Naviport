import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../web/acceso/web-session.service';
import {
  getRoleHomeRoute,
  NaviportApiError,
  NaviportApiService,
  resolveApiMediaUrl,
} from './naviport-api.service';

describe('URL de evidencia de inspección', () => {
  it('resuelve rutas de uploads contra el origen configurado para la API', () => {
    expect(
      resolveApiMediaUrl(
        '/uploads/scans/scan-123.jpg',
        'http://localhost:3000/api/v1',
        'http://localhost:4200/',
      ),
    ).toBe('http://localhost:3000/uploads/scans/scan-123.jpg');
  });

  it('rechaza rutas fuera de uploads y URLs de otro origen', () => {
    expect(
      resolveApiMediaUrl('/api/v1/auth/perfil', 'http://localhost:3000/api/v1', 'http://localhost/'),
    ).toBeNull();
    expect(
      resolveApiMediaUrl('https://example.com/uploads/scan.jpg', 'http://localhost:3000/api/v1', 'http://localhost/'),
    ).toBeNull();
  });
});

describe('getRoleHomeRoute', () => {
  it('maps each valid role to its home route and returns null for unknown roles', () => {
    expect(getRoleHomeRoute('cliente')).toBe('/cliente/inicio');
    expect(getRoleHomeRoute('operador')).toBe('/operador/inicio');
    expect(getRoleHomeRoute('gerente')).toBe('/gerente/dashboard');
    expect(getRoleHomeRoute('admin')).toBe('/admin/buques');
    expect(getRoleHomeRoute('desconocido')).toBeNull();
    expect(getRoleHomeRoute(undefined)).toBeNull();
  });
});

describe('NaviportApiService stored session & global 401 handling', () => {
  let service: NaviportApiService;
  let webSession: WebSessionService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
    service = TestBed.inject(NaviportApiService);
    webSession = TestBed.inject(WebSessionService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('reads token and user from localStorage when present', () => {
    service.setSession('local-tok', { id: 'u1', rol: 'operador', nombre: 'Ana', correo: 'ana@test.ec' });
    expect(service.getToken()).toBe('local-tok');
    expect(service.getStoredUser()).toEqual({ id: 'u1', rol: 'operador', nombre: 'Ana', correo: 'ana@test.ec' });
  });

  it('falls back to sessionStorage naviport.web-session when localStorage has no session', () => {
    sessionStorage.setItem(
      'naviport.web-session',
      JSON.stringify({
        accessToken: 'web-tok',
        usuario: { id: 'u2', rol: 'cliente', nombre: 'Importadora Sur', correo: 'imp@test.ec' },
      }),
    );

    expect(service.getToken()).toBe('web-tok');
    expect(service.getStoredUser()?.rol).toBe('cliente');
    expect(service.getStoredUser()?.nombre).toBe('Importadora Sur');
  });

  it('clearSession() clears localStorage, sessionStorage keys, and WebSessionService signal', () => {
    service.setSession('local-tok', { id: 'u1', rol: 'cliente', nombre: 'Cliente', correo: 'c@test.ec' });
    webSession.start({
      accessToken: 'web-client-tok',
      usuario: { id: 'u1', rol: 'cliente', nombre: 'Cliente', correo: 'c@test.ec' },
    });
    sessionStorage.setItem('naviport.web-session', '{"accessToken":"legacy"}');
    sessionStorage.setItem('naviport.manager-session', '{"accessToken":"mgr"}');
    sessionStorage.setItem('naviport.admin-session', '{"accessToken":"adm"}');

    expect(webSession.session()?.accessToken).toBe('web-client-tok');

    service.clearSession();

    expect(localStorage.getItem('naviport_access_token')).toBeNull();
    expect(localStorage.getItem('naviport_usuario')).toBeNull();
    expect(sessionStorage.getItem('naviport.web-session')).toBeNull();
    expect(sessionStorage.getItem('naviport.client-session')).toBeNull();
    expect(sessionStorage.getItem('naviport.manager-session')).toBeNull();
    expect(sessionStorage.getItem('naviport.admin-session')).toBeNull();
    expect(webSession.session()).toBeNull();
    expect(service.getToken()).toBeNull();
  });

  it('clears session and redirects to /login-movil on 401 from a protected endpoint (web)', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/cliente/inicio');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    service.setSession('expired-tok', { id: 'u1', rol: 'cliente', nombre: 'Cliente', correo: 'c@test.ec' });
    webSession.start({
      accessToken: 'expired-tok',
      usuario: { id: 'u1', rol: 'cliente', nombre: 'Cliente', correo: 'c@test.ec' },
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Sesión expirada' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(service.get('/auth/perfil')).rejects.toThrow(NaviportApiError);

    expect(service.getToken()).toBeNull();
    expect(webSession.session()).toBeNull();
    expect(sessionStorage.getItem('naviport.client-session')).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/login-movil', { replaceUrl: true });
  });

  it('redirects to /login on 401 from a protected endpoint when running on native platform', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/operador/inicio');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    service.setSession('expired-tok', { id: 'u2', rol: 'operador', nombre: 'Op', correo: 'op@test.ec' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'No autorizado' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(service.get('/escaner/historial')).rejects.toThrow(NaviportApiError);

    expect(service.getToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith('/login', { replaceUrl: true });
  });

  it('does NOT redirect on 401 from auth endpoints (/auth/login, /auth/registro, /auth/google)', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/introduccion');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ message: 'Credenciales inválidas' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    await expect(service.post('/auth/login', { correo: 'a@b.ec', password: 'bad' })).rejects.toThrow(
      NaviportApiError,
    );
    await expect(
      service.post('/auth/registro', { nombre: 'Test', correo: 'a@b.ec', password: 'bad' }),
    ).rejects.toThrow(NaviportApiError);
    await expect(service.post('/auth/google', { idToken: 'bad' })).rejects.toThrow(NaviportApiError);

    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('does NOT redirect in a loop when router.url is already on /login, /login-movil, or /servicios', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ message: 'No autorizado' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        }),
    );

    for (const url of ['/login', '/login-movil', '/servicios?acceso=login']) {
      vi.spyOn(router, 'url', 'get').mockReturnValue(url);
      service.setSession('tok', { id: 'u1', rol: 'cliente', nombre: 'C', correo: 'c@test.ec' });

      await expect(service.get('/auth/perfil')).rejects.toThrow(NaviportApiError);
      expect(service.getToken()).toBeNull();
    }

    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
