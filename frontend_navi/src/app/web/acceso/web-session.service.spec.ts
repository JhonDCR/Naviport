import { afterEach, describe, expect, it } from 'vitest';
import { WebSessionService } from './web-session.service';

describe('WebSessionService', () => {
  afterEach(() => sessionStorage.clear());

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
});
