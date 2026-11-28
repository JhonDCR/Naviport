import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { webRequest } from '../shared/api/web-api';
import { WebSessionService } from './web-session.service';
import { showWebStartup } from '../shared/ui/web-startup';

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

  showWebStartup();
  const token = account.accessToken;
  try {
    const response = await webRequest('auth/perfil', { token });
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
