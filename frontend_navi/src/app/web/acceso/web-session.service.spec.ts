import { afterEach, describe, expect, it, vi } from 'vitest';
import { sesionVerificadaEnEsteEquipo } from '../../core/sesion-movil';
import { WebSessionService } from './web-session.service';

describe('WebSessionService', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('restores a client session after a browser reload', () => {
    const current = new WebSessionService();
    current.start({
      accessToken: 'client-token',
      usuario: { nombre: 'Cliente', correo: 'cliente@example.test', rol: 'cliente' },
    });

    const restored = new WebSessionService();

    expect(restored.session()?.accessToken).toBe('client-token');
    expect(restored.session()?.usuario.rol).toBe('cliente');
  });

  it('cerrar sesión en la web también cierra la app móvil del navegador y el forzado de vista', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const web = new WebSessionService();
    web.start({ accessToken: 'web-tok', usuario: { nombre: 'Gary', correo: 'gary@test.ec', rol: 'cliente' } });
    localStorage.setItem('naviport_access_token', 'movil-tok');
    localStorage.setItem('naviport_usuario', JSON.stringify({ rol: 'cliente', nombre: 'Gary' }));
    localStorage.setItem('naviport_sesion_verificada', 'movil-tok'.slice(-24));
    sessionStorage.setItem('naviport_vista', 'web');

    await web.signOut();

    expect(web.session()).toBeNull();
    expect(localStorage.getItem('naviport_access_token')).toBeNull();
    expect(localStorage.getItem('naviport_usuario')).toBeNull();
    expect(sesionVerificadaEnEsteEquipo('movil-tok')).toBe(false);
    expect(sessionStorage.getItem('naviport_vista')).toBeNull();
    // Se revocan los dos tokens: el de la web y el distinto de la app.
    const revoked = fetchSpy.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization'));
    expect(revoked).toEqual(expect.arrayContaining(['Bearer web-tok', 'Bearer movil-tok']));
  });

  it('al cambiar de vista cierra toda sesión pero conserva el forzado de vista y revoca los tokens', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    const web = new WebSessionService();
    web.start({ accessToken: 'gerente-tok', usuario: { nombre: 'Ger', correo: 'g@test.ec', rol: 'gerente' } });
    localStorage.setItem('naviport_access_token', 'op-tok');
    localStorage.setItem('naviport_usuario', JSON.stringify({ rol: 'operador' }));
    sessionStorage.setItem('naviport_vista', 'movil');

    await web.signOut({ keepForcedView: true });

    expect(web.session()).toBeNull();
    expect(localStorage.getItem('naviport_access_token')).toBeNull();
    expect(localStorage.getItem('naviport_usuario')).toBeNull();
    expect(sessionStorage.getItem('naviport.manager-session')).toBeNull();
    expect(sessionStorage.getItem('naviport_vista')).toBe('movil');
    const revoked = fetchSpy.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization'));
    expect(revoked).toEqual(expect.arrayContaining(['Bearer gerente-tok', 'Bearer op-tok']));
  });

  it('sin sesión web igualmente borra y revoca la sesión móvil', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    localStorage.setItem('naviport_access_token', 'solo-movil');
    localStorage.setItem('naviport_usuario', JSON.stringify({ rol: 'cliente' }));

    await new WebSessionService().signOut({ keepForcedView: true });

    expect(localStorage.getItem('naviport_access_token')).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
