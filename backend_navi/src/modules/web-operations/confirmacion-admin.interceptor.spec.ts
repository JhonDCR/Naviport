import { CallHandler, ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { RedisService } from '../../redis/redis.service';
import {
  CONFIRMACION_MS,
  ConfirmacionAdminInterceptor,
  requiereConfirmacion,
} from './confirmacion-admin.interceptor';

describe('ConfirmacionAdminInterceptor', () => {
  const hayConfirmacion = jest.fn();
  const consultar = jest.fn();
  const consulta = { select: () => consulta, lean: () => consulta, exec: consultar };
  const interceptor = new ConfirmacionAdminInterceptor(
    { hayConfirmacion } as unknown as RedisService,
    { findById: () => consulta } as unknown as ConstructorParameters<typeof ConfirmacionAdminInterceptor>[1],
  );
  const next: CallHandler = { handle: () => of('hecho') };
  const pedir = (rol: string, entroHaceMs: number, method = 'PATCH') =>
    interceptor.intercept({
      switchToHttp: () => ({
        getRequest: () => ({
          method, path: '/api/v1/viajes/1',
          user: { sub: 'a', jti: 's', rol, iat: Math.floor((Date.now() - entroHaceMs) / 1000) },
        }),
      }),
    } as unknown as ExecutionContext, next);

  beforeEach(() => {
    hayConfirmacion.mockReset().mockResolvedValue(false);
    consultar.mockReset().mockResolvedValue({ preferencias: { confirmarCambios: true } });
  });

  it('no la pide mientras la opción esté apagada en su perfil', async () => {
    for (const usuario of [{ preferencias: {} }, { preferencias: { confirmarCambios: false } }, null]) {
      consultar.mockResolvedValue(usuario);
      await expect(pedir('admin', CONFIRMACION_MS * 2)).resolves.toBeDefined();
    }
  });

  it('pide la contraseña si entró hace rato y no la ha confirmado en esa sesión', async () => {
    await expect(pedir('admin', CONFIRMACION_MS + 60_000)).rejects.toMatchObject({ status: 428 });
    expect(hayConfirmacion).toHaveBeenCalledWith('a', 's');
    hayConfirmacion.mockResolvedValue(true);
    await expect(pedir('admin', CONFIRMACION_MS + 60_000)).resolves.toBeDefined();
  });

  it('no molesta a quien acaba de entrar, a otros roles ni al consultar', async () => {
    await expect(pedir('admin', 1_000)).resolves.toBeDefined();
    await expect(pedir('gerente', CONFIRMACION_MS * 2)).resolves.toBeDefined();
    await expect(pedir('admin', CONFIRMACION_MS * 2, 'GET')).resolves.toBeDefined();
  });

  it('protege los cambios de datos y deja libres los avisos y los borradores', () => {
    for (const ruta of ['viajes', 'buques/1', 'cargas/1/eventos', 'auth/usuarios/1/estado', 'cotizaciones/1/decision', 'paneles/1/publicacion', 'geo/puntos']) {
      expect(requiereConfirmacion('PATCH', `/api/v1/${ruta}`)).toBe(true);
    }
    for (const ruta of ['cargas/notificaciones/1/leer', 'paneles/borradores', 'auth/perfil', 'soporte/1/mensajes', 'geo/eventos']) {
      expect(requiereConfirmacion('PATCH', `/api/v1/${ruta}`)).toBe(false);
    }
  });
});
