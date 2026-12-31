import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../web/acceso/web-session.service';
import {
  getRoleHomeRoute,
  NaviportApiError,
  NaviportApiService,
  NaviportTimeoutError,
  REQUEST_TIMEOUT_MS,
  resolveApiMediaUrl,
} from './naviport-api.service';
import { isNetworkError } from './conexion.service';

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

  it('logout() borra la sesión y el forzado de vista de la pestaña', async () => {
    service.setSession('tok', { id: 'u1', rol: 'cliente', nombre: 'Ana' });
    sessionStorage.setItem('naviport_vista', 'movil');
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    await service.logout();
    expect(service.getMobileSession()).toBeNull();
    expect(sessionStorage.getItem('naviport_vista')).toBeNull();
  });

  it('sin token móvil no pide datos protegidos: responde 401, va al login y no toca la sesión web', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/cliente/inicio');
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    // Solo hay una sesión del portal web y un usuario móvil residual sin token.
    webSession.start({ accessToken: 'web-tok', usuario: { id: 'u1', rol: 'cliente', nombre: 'Gary', correo: 'g@test.ec' } });
    localStorage.setItem('naviport_usuario', JSON.stringify({ id: 'u1', rol: 'cliente', nombre: 'Gary' }));

    await expect(service.get('/cargas/mis-cargas')).rejects.toMatchObject({ status: 401 });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith('/login-movil', { replaceUrl: true });
    expect(service.getMobileUser()).toBeNull();
    expect(localStorage.getItem('naviport_usuario')).toBeNull();
    expect(webSession.session()?.accessToken).toBe('web-tok');
  });

  it('las peticiones llevan el token móvil, no el de la sesión web', async () => {
    webSession.start({ accessToken: 'web-tok', usuario: { id: 'u1', rol: 'cliente', nombre: 'Gary', correo: 'g@test.ec' } });
    service.setSession('movil-tok', { id: 'u1', rol: 'cliente', nombre: 'Gary' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: [] }), { status: 200 }));
    await service.get('/cargas/mis-cargas');
    const headers = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer movil-tok');
  });

  it('el login de Gerencia o Administración en la app no deja sesión móvil, solo la web', () => {
    service.startSession({ accessToken: 'ger-tok', usuario: { id: 'g1', rol: 'gerente', nombre: 'Ger', correo: 'g@test.ec' } });
    expect(localStorage.getItem('naviport_access_token')).toBeNull();
    expect(service.getMobileSession()).toBeNull();
    expect(service.getWebAccount()?.rol).toBe('gerente');
  });

  it('el login del Operador cierra en la pestaña la sesión web de otra cuenta', () => {
    webSession.start({ accessToken: 'ger-tok', usuario: { id: 'g1', rol: 'gerente', nombre: 'Ger', correo: 'g@test.ec' } });
    service.startSession({ accessToken: 'op-tok', usuario: { id: 'o1', rol: 'operador', nombre: 'Op', correo: 'o@test.ec' } });
    expect(webSession.session()).toBeNull();
    expect(service.getMobileSession()?.user.id).toBe('o1');
  });

  it('una sesión móvil de otra cuenta que la web de esta pestaña no se usa aquí (y no se borra)', () => {
    service.setSession('gary-tok', { id: 'c1', rol: 'cliente', nombre: 'Gary', correo: 'gary@test.ec' });
    webSession.start({ accessToken: 'acme-tok', usuario: { id: 'c2', rol: 'cliente', nombre: 'Acme', correo: 'acme@test.ec' } });
    expect(service.getMobileSession()).toBeNull();
    expect(localStorage.getItem('naviport_access_token')).toBe('gary-tok');
    webSession.start({ accessToken: 'gary-web', usuario: { id: 'c1', rol: 'cliente', nombre: 'Gary', correo: 'gary@test.ec' } });
    expect(service.getMobileSession()?.token).toBe('gary-tok');
  });

  it('una sesión móvil guardada de Administración se descarta', () => {
    service.setSession('adm-tok', { id: 'a1', rol: 'admin', nombre: 'Adm' });
    expect(service.getMobileSession()).toBeNull();
    expect(localStorage.getItem('naviport_usuario')).toBeNull();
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

describe('NaviportApiService: tiempo de espera y reintento', () => {
  let service: NaviportApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    service = TestBed.inject(NaviportApiService);
    service.setSession('tok', { id: 'u1', rol: 'operador', nombre: 'Op' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
    TestBed.resetTestingModule();
  });

  const ok = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  it('reintenta una vez una lectura que falló por la red', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(ok([1]));
    await expect(service.get('/cargas')).resolves.toEqual([1]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('no reintenta escrituras ni respuestas de error del servidor', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(service.post('/inspecciones', {})).rejects.toBeInstanceOf(TypeError);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockReset().mockResolvedValue(new Response(JSON.stringify({ message: 'No' }), { status: 500 }));
    await expect(service.get('/cargas')).rejects.toBeInstanceOf(NaviportApiError);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('corta la petición que no responde y lo trata como fallo de red', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    }));
    const result = service.post('/inspecciones', {}).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const error = await result;
    expect(error).toBeInstanceOf(NaviportTimeoutError);
    expect(isNetworkError(error)).toBe(true);
  });
});
