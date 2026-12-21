import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cerrarSesionesAlPasarAMovil, ContextoDeVista, destinoParaLaVista } from './cambio-de-vista';
import type { NaviportApiService } from './naviport-api.service';

const sinSesion: ContextoDeVista = { mobileStart: '/introduccion', mobileRole: null, webRole: null };
const cliente: ContextoDeVista = { mobileStart: '/cliente/inicio', mobileRole: 'cliente', webRole: 'cliente' };
const operador: ContextoDeVista = { mobileStart: '/operador/inicio', mobileRole: 'operador', webRole: null };
const gerenteWeb: ContextoDeVista = { mobileStart: '/introduccion', mobileRole: null, webRole: 'gerente' };
const adminWeb: ContextoDeVista = { mobileStart: '/introduccion', mobileRole: null, webRole: 'admin' };

describe('cambio entre web y vista móvil', () => {
  beforeEach(() => vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false));
  afterEach(() => vi.restoreAllMocks());

  it('al pasar a móvil, cualquier cuenta de la web va a la introducción (sin aviso ni panel anterior)', () => {
    expect(destinoParaLaVista('/gerente/dashboard', true, gerenteWeb)).toBe('/introduccion');
    expect(destinoParaLaVista('/admin/buques', true, adminWeb)).toBe('/introduccion');
    expect(destinoParaLaVista('/servicios', true, gerenteWeb)).toBe('/introduccion');
    expect(destinoParaLaVista('/portal-cliente/envios/abc', true, cliente)).toBe('/introduccion');
    expect(destinoParaLaVista('/servicios?acceso=login', true, sinSesion)).toBe('/introduccion');
    expect(destinoParaLaVista('/', true, operador)).toBe('/introduccion');
  });

  it('las rutas de la app se quedan en móvil (las vigilan sus guards)', () => {
    for (const url of ['/cliente/inicio', '/operador/escaner', '/introduccion', '/login-movil']) {
      expect(destinoParaLaVista(url, true, cliente)).toBeNull();
    }
  });

  it('al pasar a web, el Cliente va a su portal y la introducción al sitio; el Operador se queda', () => {
    expect(destinoParaLaVista('/cliente/seguimiento', false, cliente)).toBe('/portal-cliente/envios');
    expect(destinoParaLaVista('/cliente/perfil?soporte=1', false, cliente)).toBe('/portal-cliente/soporte');
    expect(destinoParaLaVista('/introduccion', false, sinSesion)).toBe('/servicios');
    expect(destinoParaLaVista('/operador/inicio', false, operador)).toBeNull();
    expect(destinoParaLaVista('/login-movil', false, sinSesion)).toBeNull();
    expect(destinoParaLaVista('/gerente/dashboard', false, gerenteWeb)).toBeNull();
  });

  it('al volver a web desde el aviso o la introducción, cada cuenta web vuelve a su panel', () => {
    expect(destinoParaLaVista('/login-movil', false, adminWeb)).toBe('/admin/inicio');
    expect(destinoParaLaVista('/login-movil', false, gerenteWeb)).toBe('/gerente/inicio');
    expect(destinoParaLaVista('/introduccion', false, { ...sinSesion, webRole: 'cliente' })).toBe('/portal-cliente');
    expect(destinoParaLaVista('/login-movil', false, operador)).toBeNull();
  });

  describe('cierre de sesión al pasar a móvil', () => {
    const apiFalsa = () => {
      const endAllSessionsForViewChange = vi.fn().mockResolvedValue(undefined);
      return { api: { endAllSessionsForViewChange } as unknown as NaviportApiService, endAllSessionsForViewChange };
    };

    it('cierra toda sesión y manda a la introducción desde cualquier ruta web o de cuenta', () => {
      for (const url of ['/admin/inicio', '/gerente/inicio', '/portal-cliente', '/cliente/inicio', '/operador/escaner']) {
        const { api, endAllSessionsForViewChange } = apiFalsa();
        expect(cerrarSesionesAlPasarAMovil(api, url)).toBe('/introduccion');
        expect(endAllSessionsForViewChange).toHaveBeenCalledTimes(1);
      }
    });

    it('cierra la sesión sin navegar si ya está en introducción o acceso', () => {
      for (const url of ['/introduccion', '/login', '/login-movil?vista=movil']) {
        const { api, endAllSessionsForViewChange } = apiFalsa();
        expect(cerrarSesionesAlPasarAMovil(api, url)).toBeNull();
        expect(endAllSessionsForViewChange).toHaveBeenCalledTimes(1);
      }
    });
  });
});
