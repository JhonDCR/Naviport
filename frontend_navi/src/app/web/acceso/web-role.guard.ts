import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { WebSessionService } from './web-session.service';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export const requireWebRole = (expectedRole: 'admin' | 'gerente' | 'cliente'): CanActivateChildFn => async (_route, state) => {
  const sessions = inject(WebSessionService);
  const router = inject(Router);
  const login = router.createUrlTree(['/servicios'], {
    queryParams: { acceso: 'login', destino: state.url },
  });
  const account = sessions.session();
  if (account?.usuario.rol !== expectedRole) return login;

  const token = account.accessToken;
  try {
    const response = await fetch(`${environment.webApiBaseUrl}/auth/perfil`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if ([401, 403, 404].includes(response.status)) sessions.expire(token);
    if (!response.ok) return login;

    const payload: unknown = await response.json();
    const data = isRecord(payload) ? payload['data'] : undefined;
    const role = isRecord(data) && typeof data['rol'] === 'string' ? data['rol'] : null;
    if (role !== expectedRole) sessions.expire(token);
    return role === expectedRole && sessions.session()?.accessToken === token ? true : login;
  } catch {
    return login;
  }
};
