import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RedisService } from '../../../redis/redis.service';
import {
  registerSessionInRegistry,
  removeSessionFromRegistry,
} from '../session-registry.util';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const jwtSecret = 'test-secret-naviport';
  let jwtService: JwtService;
  let guard: JwtAuthGuard;

  const mockRedisService = {
    obtenerSesion: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string) => (key === 'JWT_SECRET' ? jwtSecret : undefined)),
  } as unknown as ConfigService;

  const createContext = (authorization?: string) => {
    const req: { headers: Record<string, string | undefined>; user?: unknown } = {
      headers: { authorization },
    };
    const context = {
      switchToHttp: () => ({
        getRequest: () => req,
      }),
    } as unknown as ExecutionContext;
    return { context, req };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jwtService = new JwtService({ secret: jwtSecret });
    guard = new JwtAuthGuard(
      jwtService,
      mockConfigService,
      mockRedisService as unknown as RedisService,
    );
  });

  it('rejects requests without Bearer token', async () => {
    const { context } = createContext();
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects invalid or tampered JWT', async () => {
    const { context } = createContext('Bearer invalid.jwt.token');
    await expect(guard.canActivate(context)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('accepts valid token against legacy single-token Redis session', async () => {
    const token = await jwtService.signAsync({
      sub: 'user-1',
      correo: 'cliente@naviport.com',
      rol: 'cliente',
      nombre: 'Cliente Demo',
    });
    mockRedisService.obtenerSesion.mockResolvedValue({
      token,
      rol: 'cliente',
      activo: 'true',
    });

    const { context, req } = createContext(`Bearer ${token}`);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.user).toEqual(expect.objectContaining({ sub: 'user-1' }));
  });

  it('allows concurrent web and mobile sessions and revokes only the logged-out session', async () => {
    const webToken = await jwtService.signAsync({
      sub: 'user-2',
      correo: 'operador@naviport.com',
      rol: 'operador',
      nombre: 'Operador Puerto',
      jti: 'sid-web',
      canal: 'web',
    });
    const mobileToken = await jwtService.signAsync({
      sub: 'user-2',
      correo: 'operador@naviport.com',
      rol: 'operador',
      nombre: 'Operador Puerto',
      jti: 'sid-movil',
      canal: 'movil',
    });

    const afterWeb = registerSessionInRegistry(null, 'sid-web', webToken, 'web');
    const afterBoth = registerSessionInRegistry(
      afterWeb,
      'sid-movil',
      mobileToken,
      'movil',
    );

    mockRedisService.obtenerSesion.mockResolvedValue({
      token: afterBoth,
      rol: 'operador',
      activo: 'true',
    });

    const webCtx = createContext(`Bearer ${webToken}`);
    const mobileCtx = createContext(`Bearer ${mobileToken}`);
    await expect(guard.canActivate(webCtx.context)).resolves.toBe(true);
    await expect(guard.canActivate(mobileCtx.context)).resolves.toBe(true);

    // Logout web session only
    const afterWebLogout = removeSessionFromRegistry(afterBoth, 'sid-web');
    mockRedisService.obtenerSesion.mockResolvedValue({
      token: afterWebLogout.serialized ?? '',
      rol: 'operador',
      activo: 'true',
    });

    await expect(guard.canActivate(webCtx.context)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(guard.canActivate(mobileCtx.context)).resolves.toBe(true);
  });

  it('rejects all concurrent sessions when user is suspended (session revoked in Redis)', async () => {
    const webToken = await jwtService.signAsync({
      sub: 'user-3',
      correo: 'suspendido@naviport.com',
      rol: 'cliente',
      nombre: 'Cliente',
      jti: 'sid-web',
      canal: 'web',
    });
    const mobileToken = await jwtService.signAsync({
      sub: 'user-3',
      correo: 'suspendido@naviport.com',
      rol: 'cliente',
      nombre: 'Cliente',
      jti: 'sid-movil',
      canal: 'movil',
    });

    mockRedisService.obtenerSesion.mockResolvedValue(null);

    await expect(
      guard.canActivate(createContext(`Bearer ${webToken}`).context),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      guard.canActivate(createContext(`Bearer ${mobileToken}`).context),
    ).rejects.toThrow(UnauthorizedException);
  });
});
