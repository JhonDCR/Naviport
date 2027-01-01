import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerRequest } from '@nestjs/throttler';

export interface RouteThrottlePolicy {
  limit: number;
  ttl: number;
  strict: boolean;
}

const ONE_MINUTE_MS = 60_000;

export const DEFAULT_THROTTLE_LIMIT = 120;
export const DEFAULT_THROTTLE_TTL = ONE_MINUTE_MS;

/**
 * Límites por IP (además del límite por cuenta de 5 intentos/60 s de `ratelimit:login:{correo}` en Redis):
 * el de IP frena a quien prueba muchas cuentas distintas desde el mismo origen.
 */
const EXACT_STRICT_POLICIES: Record<string, { limit: number; ttl: number }> = {
  '/auth/login': { limit: 10, ttl: ONE_MINUTE_MS },
  '/auth/cambiar-password': { limit: 5, ttl: ONE_MINUTE_MS },
  '/auth/confirmacion-cambios': { limit: 10, ttl: ONE_MINUTE_MS },
  '/auth/confirmar-password': { limit: 10, ttl: ONE_MINUTE_MS },
  '/auth/registro': { limit: 5, ttl: ONE_MINUTE_MS },
  '/auth/google': { limit: 10, ttl: ONE_MINUTE_MS },
  '/auth/google/config': { limit: 15, ttl: ONE_MINUTE_MS },
  '/auth/google/challenge': { limit: 15, ttl: ONE_MINUTE_MS },
};

const PREFIX_STRICT_POLICIES: Array<{
  prefix: string;
  limit: number;
  ttl: number;
}> = [
  { prefix: '/soporte', limit: 15, ttl: ONE_MINUTE_MS },
  { prefix: '/cotizaciones', limit: 15, ttl: ONE_MINUTE_MS },
];

/** El chat de soporte consulta mensajes cada pocos segundos; crear tickets conserva el límite estricto. */
const CHAT_MESSAGE_LIMIT = { limit: 40, ttl: ONE_MINUTE_MS };
const SUPPORT_TICKET_PATH = /^\/soporte\/[a-f\d]{24}(\/mensajes)?$/;

export function normalizeThrottlePath(rawUrl?: string): string {
  if (!rawUrl) {
    return '/';
  }
  const withoutQuery = rawUrl.split('?')[0].trim().toLowerCase();
  const withoutPrefix = withoutQuery.replace(/^\/api\/v\d+(?=\/|$)/, '');
  const trimmed = withoutPrefix.replace(/\/+$/, '');
  return trimmed || '/';
}

export function resolveRouteThrottlePolicy(
  rawUrl?: string,
  defaultLimit = DEFAULT_THROTTLE_LIMIT,
  defaultTtl = DEFAULT_THROTTLE_TTL,
  method = '',
): RouteThrottlePolicy {
  const normalized = normalizeThrottlePath(rawUrl);
  const exact = EXACT_STRICT_POLICIES[normalized];
  if (exact) {
    return { ...exact, strict: true };
  }

  const chat = SUPPORT_TICKET_PATH.exec(normalized);
  if (chat && !chat[1] && method === 'GET') {
    return { limit: defaultLimit, ttl: defaultTtl, strict: false };
  }
  if (chat?.[1] && method === 'POST') {
    return { ...CHAT_MESSAGE_LIMIT, strict: true };
  }

  for (const rule of PREFIX_STRICT_POLICIES) {
    if (
      normalized === rule.prefix ||
      normalized.startsWith(`${rule.prefix}/`)
    ) {
      return { limit: rule.limit, ttl: rule.ttl, strict: true };
    }
  }

  return { limit: defaultLimit, ttl: defaultTtl, strict: false };
}

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
    if (
      process.env.NODE_ENV === 'test' &&
      process.env.ENABLE_THROTTLER_IN_TEST !== 'true'
    ) {
      return true;
    }
    return super.shouldSkip(context);
  }

  protected async handleRequest(
    requestProps: ThrottlerRequest,
  ): Promise<boolean> {
    const { req } = this.getRequestResponse(requestProps.context);
    const rawUrl =
      typeof req?.originalUrl === 'string'
        ? req.originalUrl
        : typeof req?.url === 'string'
          ? req.url
          : '';
    const policy = resolveRouteThrottlePolicy(
      rawUrl,
      requestProps.limit,
      requestProps.ttl,
      typeof req?.method === 'string' ? req.method : '',
    );

    return super.handleRequest({
      ...requestProps,
      limit: policy.limit,
      ttl: policy.ttl,
    });
  }

  protected async getErrorMessage(): Promise<string> {
    return Promise.resolve(
      'Demasiadas solicitudes. Intenta nuevamente en unos momentos.',
    );
  }
}
