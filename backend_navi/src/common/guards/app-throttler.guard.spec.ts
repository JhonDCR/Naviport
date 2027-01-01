import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ThrottlerException,
  ThrottlerStorageService,
} from '@nestjs/throttler';
import {
  AppThrottlerGuard,
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL,
  normalizeThrottlePath,
  resolveRouteThrottlePolicy,
} from './app-throttler.guard';

describe('AppThrottlerGuard', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalEnableInTest = process.env.ENABLE_THROTTLER_IN_TEST;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalEnableInTest === undefined) {
      delete process.env.ENABLE_THROTTLER_IN_TEST;
    } else {
      process.env.ENABLE_THROTTLER_IN_TEST = originalEnableInTest;
    }
  });

  const createContext = (
    url: string,
    ip = '127.0.0.1',
    handlerName = 'mockHandler',
  ): ExecutionContext => {
    class MockController {}
    const handler = Object.defineProperty(
      function routeHandler() {
        return true;
      },
      'name',
      { value: handlerName },
    );
    const headers: Record<string, string | number> = {};
    const req = { originalUrl: url, url, ip, headers: {} };
    const res = {
      header: (name: string, value: string | number) => {
        headers[name] = value;
      },
    };
    return {
      getClass: () => MockController,
      getHandler: () => handler,
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    } as unknown as ExecutionContext;
  };

  it('normalizes versioned prefixes, query params, and trailing slashes', () => {
    expect(normalizeThrottlePath('/api/v1/auth/registro?source=web')).toBe(
      '/auth/registro',
    );
    expect(normalizeThrottlePath('/api/v1/soporte/')).toBe('/soporte');
    expect(normalizeThrottlePath('/api/v1/COTIZACIONES/123')).toBe(
      '/cotizaciones/123',
    );
  });

  it('assigns stricter policies to sensitive endpoints and default policy to general routes', () => {
    const login = resolveRouteThrottlePolicy('/api/v1/auth/login');
    expect(login).toEqual({ limit: 10, ttl: 60_000, strict: true });
    expect(resolveRouteThrottlePolicy('/api/v1/auth/cambiar-password').limit).toBe(5);

    const registro = resolveRouteThrottlePolicy('/api/v1/auth/registro');
    expect(registro.strict).toBe(true);
    expect(registro.limit).toBe(5);

    const google = resolveRouteThrottlePolicy('/api/v1/auth/google');
    expect(google.strict).toBe(true);
    expect(google.limit).toBe(10);

    const googleConfig = resolveRouteThrottlePolicy(
      '/api/v1/auth/google/config',
    );
    expect(googleConfig.strict).toBe(true);
    expect(googleConfig.limit).toBe(15);

    const soporte = resolveRouteThrottlePolicy('/api/v1/soporte');
    expect(soporte.strict).toBe(true);
    expect(soporte.limit).toBe(15);

    const ticket = '/api/v1/soporte/6b36f2467a9ef4a62ef4cbc8';
    expect(resolveRouteThrottlePolicy(ticket, undefined, undefined, 'GET').limit).toBe(DEFAULT_THROTTLE_LIMIT);
    expect(resolveRouteThrottlePolicy(`${ticket}/mensajes`, undefined, undefined, 'POST').limit).toBe(40);
    expect(resolveRouteThrottlePolicy(`${ticket}/responder`, undefined, undefined, 'PATCH').limit).toBe(15);

    const cotizaciones = resolveRouteThrottlePolicy('/api/v1/cotizaciones');
    expect(cotizaciones.strict).toBe(true);
    expect(cotizaciones.limit).toBe(15);

    const general = resolveRouteThrottlePolicy('/api/v1/cargas');
    expect(general.strict).toBe(false);
    expect(general.limit).toBe(DEFAULT_THROTTLE_LIMIT);
  });

  it('skips throttling by default when NODE_ENV is test to avoid flaky 429 in tests', async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.ENABLE_THROTTLER_IN_TEST;

    const storage = new ThrottlerStorageService();
    const guard = new AppThrottlerGuard(
      [{ name: 'default', ttl: DEFAULT_THROTTLE_TTL, limit: 2 }],
      storage,
      new Reflector(),
    );
    await guard.onModuleInit();

    const ctx = createContext('/api/v1/auth/registro', '10.0.0.1');
    for (let i = 0; i < 10; i += 1) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }
    storage.onApplicationShutdown();
  });

  it('enforces strict limit on /auth/registro and throws ThrottlerException (429) once exceeded', async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_THROTTLER_IN_TEST = 'true';

    const storage = new ThrottlerStorageService();
    const guard = new AppThrottlerGuard(
      [
        {
          name: 'default',
          ttl: DEFAULT_THROTTLE_TTL,
          limit: DEFAULT_THROTTLE_LIMIT,
        },
      ],
      storage,
      new Reflector(),
    );
    await guard.onModuleInit();

    const ctx = createContext('/api/v1/auth/registro', '10.0.0.99', 'registrar');
    for (let i = 0; i < 5; i += 1) {
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    }
    await expect(guard.canActivate(ctx)).rejects.toThrow(ThrottlerException);

    // General route with same IP is still allowed under its higher limit
    const generalCtx = createContext('/api/v1/health', '10.0.0.99', 'health');
    for (let i = 0; i < 8; i += 1) {
      await expect(guard.canActivate(generalCtx)).resolves.toBe(true);
    }

    storage.onApplicationShutdown();
  });
});
