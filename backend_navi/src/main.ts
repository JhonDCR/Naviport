import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { join, resolve, sep } from 'path';
import { AppModule } from './app.module';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { getRequiredEnv } from './common/config/env.config';
import type { JwtPayload } from './common/interfaces/api-response.interface';
import { RedisService } from './redis/redis.service';
import { isSessionTokenActive } from './modules/auth/session-registry.util';

export const DEFAULT_CORS_ORIGINS = [
  'http://localhost:8100',
  'http://localhost:4200',
  'http://localhost:3000',
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
];

export function resolveAllowedOrigins(rawOrigins?: string): string[] {
  if (!rawOrigins || !rawOrigins.trim()) {
    return [...DEFAULT_CORS_ORIGINS];
  }
  const parsed = rawOrigins
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
  return parsed.length > 0 ? parsed : [...DEFAULT_CORS_ORIGINS];
}

export function createCorsOriginValidator(allowedOrigins: string[]) {
  const allowedSet = new Set(allowedOrigins);
  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ): void => {
    if (!origin) {
      callback(null, true);
      return;
    }
    const normalized = origin.trim().replace(/\/+$/, '');
    callback(null, allowedSet.has(normalized));
  };
}

export function extractRequestOrigin(headerValue?: string): string | null {
  if (!headerValue) {
    return null;
  }
  try {
    const parsed = new URL(headerValue);
    const origin =
      parsed.origin !== 'null'
        ? parsed.origin
        : `${parsed.protocol}//${parsed.host}`;
    return origin.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export interface UploadsMiddlewareOptions {
  uploadsDir: string;
  allowedOrigins: string[];
  jwtService: JwtService;
  jwtSecret: string;
  redisService: Pick<RedisService, 'obtenerSesion'>;
}

function sendUploadsError(
  res: Response,
  statusCode: number,
  message: string,
): void {
  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    data: null,
    timestamp: new Date().toISOString(),
  });
}

function extractTokenFromUploadRequest(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader) {
    const [type, token] = authHeader.split(' ');
    if (type === 'Bearer' && token) {
      return token.trim();
    }
  }
  const queryToken = req.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
    return queryToken.trim();
  }
  return undefined;
}

export function createUploadsSecurityMiddleware(
  options: UploadsMiddlewareOptions,
) {
  const uploadsRoot = resolve(options.uploadsDir);
  const allowedSet = new Set(options.allowedOrigins);

  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const requestOrigin = extractRequestOrigin(
      typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
    );
    if (requestOrigin && allowedSet.has(requestOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendUploadsError(res, 405, 'Método no permitido');
      return;
    }

    const rawOriginalPath = (req.originalUrl ?? req.url ?? '').split('?')[0];
    const rawRelativePath = req.path ?? '';

    if (
      rawOriginalPath.includes('..') ||
      rawOriginalPath.includes('\\') ||
      rawOriginalPath.includes('\0') ||
      /%2e%2e/i.test(rawOriginalPath) ||
      /%5c/i.test(rawOriginalPath) ||
      /%00/i.test(rawOriginalPath)
    ) {
      sendUploadsError(res, 403, 'Ruta de archivo no permitida');
      return;
    }

    let decodedRelativePath: string;
    try {
      decodedRelativePath = decodeURIComponent(rawRelativePath);
    } catch {
      sendUploadsError(res, 400, 'Ruta de archivo inválida');
      return;
    }

    if (
      decodedRelativePath.includes('..') ||
      decodedRelativePath.includes('\\') ||
      decodedRelativePath.includes('\0')
    ) {
      sendUploadsError(res, 403, 'Ruta de archivo no permitida');
      return;
    }

    const sanitizedRelative = decodedRelativePath.replace(/^\/+/, '');
    const targetPath = resolve(uploadsRoot, sanitizedRelative);
    if (
      targetPath !== uploadsRoot &&
      !targetPath.startsWith(`${uploadsRoot}${sep}`)
    ) {
      sendUploadsError(res, 403, 'Ruta de archivo no permitida');
      return;
    }

    const token = extractTokenFromUploadRequest(req);
    if (token) {
      try {
        const payload = await options.jwtService.verifyAsync<
          JwtPayload & { jti?: string }
        >(token, {
          secret: options.jwtSecret,
        });
        const sesion = await options.redisService.obtenerSesion(payload.sub);
        if (
          !sesion ||
          sesion.activo !== 'true' ||
          !isSessionTokenActive(sesion.token, token, payload.jti)
        ) {
          sendUploadsError(
            res,
            401,
            'Sesión expirada o revocada para acceder al archivo',
          );
          return;
        }
        next();
        return;
      } catch {
        sendUploadsError(
          res,
          401,
          'Token JWT inválido o expirado para acceder al archivo',
        );
        return;
      }
    }

    // Permite carga de <img> desde orígenes frontend autorizados (Origin o Referer)
    const refererOrigin = extractRequestOrigin(
      typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
    );
    const effectiveOrigin = requestOrigin ?? refererOrigin;
    if (effectiveOrigin && allowedSet.has(effectiveOrigin)) {
      next();
      return;
    }

    sendUploadsError(
      res,
      401,
      'Acceso a archivos requiere autenticación o un origen autorizado',
    );
  };
}

/**
 * Middleware, prefijo, validación, interceptor y filtro globales. Lo usan el arranque real y las
 * pruebas E2E, para que estas ejerciten exactamente el mismo pipeline HTTP.
 */
export function configurarApp(
  app: NestExpressApplication,
  opciones: { uploadsDir?: string } = {},
): void {
  const configService = app.get(ConfigService);
  const jwtService = app.get(JwtService);
  const redisService = app.get(RedisService);
  const allowedOrigins = resolveAllowedOrigins(
    configService.get<string>('CORS_ORIGINS'),
  );
  const jwtSecret = getRequiredEnv(configService, 'JWT_SECRET');
  const uploadsDir = opciones.uploadsDir ?? join(process.cwd(), 'uploads');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.enableCors({
    origin: createCorsOriginValidator(allowedOrigins),
    credentials: true,
  });

  app.use(
    '/uploads',
    createUploadsSecurityMiddleware({
      uploadsDir,
      allowedOrigins,
      jwtService,
      jwtSecret,
      redisService,
    }),
  );

  app.useStaticAssets(uploadsDir, {
    prefix: '/uploads/',
    dotfiles: 'deny',
    setHeaders: (res) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });

  app.setGlobalPrefix('api/v1');

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
}

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configurarApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('NaviPort Tracking API (OceanTrack)')
    .setDescription(
      'API RESTful NoSQL (MongoDB + Redis) para gestión de flota naviera y rastreo marítimo de importaciones.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.APP_PORT ?? 3000;
  await app.listen(port);
  logger.log(`API corriendo en: http://localhost:${port}/api/v1`);
  logger.log(`Swagger UI en: http://localhost:${port}/api/docs`);
}

if (require.main === module) {
  void bootstrap();
}
