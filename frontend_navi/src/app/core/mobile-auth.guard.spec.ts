import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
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
import {
  portalClienteUrlFor,
  redirectClientToWebOnDesktop,
  redirectIntroToWebOnDesktop,
  requireMobileClient,
  requireMobileOperator,
  SESSION_WATCH_MS,
  watchMobileSession,
} from './mobile-auth.guard';
import { NaviportApiError, NaviportApiService } from './naviport-api.service';
import {
  FORCED_VIEW_KEY,
  jwtExpired,
  olvidarSesionConfirmada,
  recordarSesionConfirmada,
  sesionVerificadaEnEsteEquipo,
} from './sesion-movil';

const route = {} as ActivatedRouteSnapshot;
const state = { url: '/cliente/inicio' } as RouterStateSnapshot;

/** JWT sin firma válida, solo con `exp`: basta para el guard, que no verifica la firma. */
function fakeJwt(expSecondsFromNow: number, sub = 'u'): string {
  const payload = btoa(JSON.stringify({ sub, exp: Math.floor(Date.now() / 1000) + expSecondsFromNow }))
    .replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `e30.${payload}.firma`;
}

describe('mobile-auth.guard', () => {
  let api: NaviportApiService;
  let router: Router;
  let profile: ReturnType<typeof vi.spyOn>;

  const run = (guard: typeof requireMobileClient) =>
    TestBed.runInInjectionContext(() => guard(route, state)) as Promise<boolean | UrlTree>;
  const url = (result: boolean | UrlTree) => (result instanceof UrlTree ? router.serializeUrl(result) : result);

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    olvidarSesionConfirmada();
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    api = TestBed.inject(NaviportApiService);
    router = TestBed.inject(Router);
    profile = vi.spyOn(api, 'get').mockImplementation(async () => ({ rol: 'cliente' }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('sin sesión lleva a /login-movil en el navegador y a /login en la app nativa', async () => {
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    expect(url(await run(requireMobileOperator))).toBe('/login');
  });

  it('rechaza sin red un token vencido y borra la sesión', async () => {
    api.setSession(fakeJwt(-60), { id: '1', rol: 'cliente', nombre: 'Acme' });
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    expect(profile).not.toHaveBeenCalled();
    expect(api.getMobileSession()).toBeNull();
  });

  it('confirma con /auth/perfil una vez por minuto', async () => {
    api.setSession(fakeJwt(3600), { id: '1', rol: 'cliente', nombre: 'Acme' });
    expect(await run(requireMobileClient)).toBe(true);
    expect(await run(requireMobileClient)).toBe(true);
    expect(profile).toHaveBeenCalledTimes(1);
    expect(profile).toHaveBeenCalledWith('/auth/perfil');
  });

  it('cerrar sesión o un 401 obligan a confirmar de nuevo', async () => {
    const token = fakeJwt(3600);
    api.setSession(token, { id: '1', rol: 'cliente', nombre: 'Acme' });
    await run(requireMobileClient);
    api.clearSession(); // lo que hacen logout() y cualquier 401
    api.setSession(token, { id: '1', rol: 'cliente', nombre: 'Acme' });
    await run(requireMobileClient);
    expect(profile).toHaveBeenCalledTimes(2);
  });

  it('si la API rechaza la sesión, la borra y pide el acceso', async () => {
    api.setSession(fakeJwt(3600), { id: '1', rol: 'cliente', nombre: 'Acme' });
    profile.mockRejectedValueOnce(new NaviportApiError(401, 'Sesión expirada'));
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    expect(api.getMobileSession()).toBeNull();
  });

  it('sin conexión entra solo con una sesión que la API ya aceptó en este equipo', async () => {
    const token = fakeJwt(3600);
    api.setSession(token, { id: '1', rol: 'operador', nombre: 'Op' });
    profile.mockImplementation(async () => ({ rol: 'operador' }));
    expect(await run(requireMobileOperator)).toBe(true); // verificada en línea
    expect(sesionVerificadaEnEsteEquipo(token)).toBe(true);

    olvidarSesionConfirmada();
    recordarSesionConfirmada(token, Date.now() - 120_000); // otra apertura, ya sin la caché de 60 s
    profile.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await run(requireMobileOperator)).toBe(true);
  });

  it('sin conexión, una sesión nunca verificada va al login y no se borra', async () => {
    api.setSession(fakeJwt(3600), { id: '1', rol: 'cliente', nombre: 'Gary' });
    profile.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    expect(api.getMobileSession()).not.toBeNull();
  });

  it('cerrar sesión borra la marca de verificación del equipo', async () => {
    const token = fakeJwt(3600);
    api.setSession(token, { id: '1', rol: 'cliente', nombre: 'Gary' });
    await run(requireMobileClient);
    expect(sesionVerificadaEnEsteEquipo(token)).toBe(true);
    api.clearSession();
    expect(sesionVerificadaEnEsteEquipo(token)).toBe(false);
    expect(localStorage.getItem('naviport_sesion_verificada')).toBeNull();
  });

  it('manda cada rol a su inicio', async () => {
    api.setSession(fakeJwt(3600), { id: '1', rol: 'cliente', nombre: 'Acme' });
    expect(url(await run(requireMobileOperator))).toBe('/cliente/inicio');
    api.setSession(fakeJwt(3600), { id: '2', rol: 'operador', nombre: 'Op' });
    expect(url(await run(requireMobileClient))).toBe('/operador/inicio');
    // Gerencia no tiene app móvil: una sesión móvil suya (de versiones anteriores) se descarta.
    api.setSession(fakeJwt(3600), { id: '3', rol: 'gerente', nombre: 'Ger' });
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    expect(localStorage.getItem('naviport_access_token')).toBeNull();
  });

  it('no abre la app móvil con la sesión del portal web', async () => {
    sessionStorage.setItem('naviport.client-session', JSON.stringify({
      accessToken: fakeJwt(3600),
      usuario: { id: '9', rol: 'cliente', nombre: 'Web Client', correo: 'w@b.ec' },
    }));
    expect(url(await run(requireMobileClient))).toBe('/login-movil');
    // La web sigue leyendo su sesión a través de getToken().
    expect(api.getToken()).toBeTruthy();
  });
});

describe('jwtExpired', () => {
  it('distingue tokens vigentes, vencidos e ilegibles', () => {
    expect(jwtExpired(fakeJwt(60))).toBe(false);
    expect(jwtExpired(fakeJwt(-1))).toBe(true);
    expect(jwtExpired('no-es-un-jwt')).toBe(true);
  });
});

describe('vista del Cliente en el navegador', () => {
  const original = window.matchMedia;

  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    window.matchMedia = original;
    vi.restoreAllMocks();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  const guard = (target: string) =>
    TestBed.runInInjectionContext(() => redirectClientToWebOnDesktop(route, { url: target } as RouterStateSnapshot));
  const serialize = (result: unknown) => (result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result);

  it('traduce cada pantalla al portal web conservando la subruta', () => {
    expect(portalClienteUrlFor('/cliente/inicio')).toBe('/portal-cliente');
    expect(portalClienteUrlFor('/cliente/seguimiento')).toBe('/portal-cliente/envios');
    expect(portalClienteUrlFor('/cliente/detalle/abc123')).toBe('/portal-cliente/envios/abc123');
    expect(portalClienteUrlFor('/cliente/cotizaciones')).toBe('/portal-cliente/cotizaciones');
    expect(portalClienteUrlFor('/cliente/perfil?soporte=1')).toBe('/portal-cliente/soporte');
    expect(portalClienteUrlFor('/cliente/perfil')).toBe('/portal-cliente/perfil');
  });

  it('en escritorio lleva al portal; con ?vista=movil o en la app nativa se queda', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    expect(serialize(guard('/cliente/detalle/abc123'))).toBe('/portal-cliente/envios/abc123');
    expect(guard('/cliente/inicio?vista=movil')).toBe(true);
    expect(sessionStorage.getItem(FORCED_VIEW_KEY)).toBe('movil');
    sessionStorage.clear();
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    expect(guard('/cliente/inicio')).toBe(true);
  });

  it('?vista=web saca al Cliente de la app móvil también en un teléfono', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36');
    expect(guard('/cliente/inicio')).toBe(true);
    expect(serialize(guard('/cliente/seguimiento?vista=web'))).toBe('/portal-cliente/envios');
  });

  const intro = (target: string) =>
    TestBed.runInInjectionContext(() => redirectIntroToWebOnDesktop(route, { url: target } as RouterStateSnapshot));

  it('la introducción en escritorio o con ?vista=web va al sitio; en un teléfono o la app se muestra', () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    expect(serialize(intro('/introduccion'))).toBe('/servicios');
    ua.mockReturnValue('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36');
    expect(intro('/introduccion')).toBe(true);
    expect(serialize(intro('/introduccion?vista=web'))).toBe('/servicios');
    sessionStorage.clear();
    ua.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    expect(intro('/introduccion')).toBe(true);
  });
});

describe('watchMobileSession (shell abierto)', () => {
  let api: NaviportApiService;
  let router: Router;
  let navigate: ReturnType<typeof vi.spyOn>;
  let injector: EnvironmentInjector;
  let currentUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    api = TestBed.inject(NaviportApiService);
    router = TestBed.inject(Router);
    navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    currentUrl = vi.spyOn(router, 'url', 'get').mockReturnValue('/cliente/inicio');
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  });

  afterEach(() => {
    try {
      injector.destroy();
    } catch {
      // La prueba ya lo destruyó.
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  const watch = (role: 'cliente' | 'operador') => injector.runInContext(() => watchMobileSession(role));

  it('con la sesión vigente no hace nada', () => {
    api.setSession(fakeJwt(3600), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    vi.advanceTimersByTime(SESSION_WATCH_MS * 3);
    window.dispatchEvent(new Event('focus'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('si se borra el token con la pantalla abierta, va al login', () => {
    api.setSession(fakeJwt(3600), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    localStorage.removeItem('naviport_access_token');
    vi.advanceTimersByTime(SESSION_WATCH_MS);
    expect(navigate).toHaveBeenCalledWith('/login-movil', { replaceUrl: true });
  });

  it('si el cierre llega desde otra pestaña, sale al momento', () => {
    api.setSession(fakeJwt(3600), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: 'naviport_access_token' }));
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('un token vencido borra la sesión y va al login', () => {
    api.setSession(fakeJwt(-10), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    window.dispatchEvent(new Event('focus'));
    expect(api.getMobileSession()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login-movil', { replaceUrl: true });
  });

  it('si la sesión pasa a otro rol, va al inicio de ese rol', () => {
    api.setSession(fakeJwt(3600), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    api.setSession(fakeJwt(3600), { id: 'u2', rol: 'operador', nombre: 'Op' });
    vi.advanceTimersByTime(SESSION_WATCH_MS);
    expect(navigate).toHaveBeenCalledWith('/operador/inicio', { replaceUrl: true });
  });

  it('no actúa si su shell no es la pantalla activa (Ionic puede conservarlo en la pila)', () => {
    api.setSession(fakeJwt(3600), { id: '1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    currentUrl.mockReturnValue('/login-movil');
    localStorage.clear();
    vi.advanceTimersByTime(SESSION_WATCH_MS * 2);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('al destruirse el shell deja de vigilar', () => {
    api.setSession(fakeJwt(3600), { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    watch('cliente');
    injector.destroy();
    localStorage.clear();
    vi.advanceTimersByTime(SESSION_WATCH_MS * 2);
    window.dispatchEvent(new Event('focus'));
    expect(navigate).not.toHaveBeenCalled();
  });
});
