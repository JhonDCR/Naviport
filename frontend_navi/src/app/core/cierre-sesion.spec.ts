import { NavController } from '@ionic/angular';
import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cerrarSesionMovil } from './cierre-sesion';
import { NaviportApiService } from './naviport-api.service';

describe('cerrarSesionMovil', () => {
  afterEach(() => vi.restoreAllMocks());

  const setup = (logout: () => Promise<void>) => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    const api = { logout: vi.fn(logout) } as unknown as NaviportApiService;
    const nav = { navigateRoot: vi.fn(async () => true) } as unknown as NavController;
    return { api, nav };
  };

  it('revoca la sesión y abre el login como raíz, sin dejar la pantalla anterior en la pila', async () => {
    const { api, nav } = setup(async () => undefined);
    await cerrarSesionMovil(api, nav);
    expect(api.logout).toHaveBeenCalledTimes(1);
    expect(nav.navigateRoot).toHaveBeenCalledWith('/login-movil', { replaceUrl: true, animated: false });
  });

  it('si la API falla, igual sale al login (logout() ya borró la sesión local)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api, nav } = setup(async () => {
      throw new TypeError('Failed to fetch');
    });
    await cerrarSesionMovil(api, nav);
    expect(nav.navigateRoot).toHaveBeenCalledWith('/login-movil', { replaceUrl: true, animated: false });
  });
});
