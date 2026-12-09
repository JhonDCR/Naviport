import { Injectable, inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { isRecord, webRequest } from '../shared/api/web-api';
import { WebSessionService } from './web-session.service';
import { showWebStartup } from '../shared/ui/web-startup';

type WebRole = 'admin' | 'gerente' | 'cliente';

/** Inicio de cada área web: una sesión de otro rol vuelve a la suya en vez de ver el acceso de nuevo. */
const roleHome: Record<WebRole, string> = { admin: '/admin/inicio', gerente: '/gerente/dashboard', cliente: '/portal-cliente' };
const isWebRole = (role: unknown): role is WebRole => typeof role === 'string' && Object.hasOwn(roleHome, role);

/** Ruta de inicio del área de un rol web, o `null` si el rol no tiene área web. */
export const webRoleHome = (role: unknown): string | null => isWebRole(role) ? roleHome[role] : null;

/** Una confirmación del rol vale este tiempo; evita una llamada a `auth/perfil` en cada clic del menú. */
const verificationTtlMs = 60_000;

@Injectable({ providedIn: 'root' })
class RoleVerification {
  private last: { token: string; role: WebRole; at: number } | null = null;

  isFresh(token: string, role: WebRole): boolean {
    return this.last?.token === token && this.last.role === role && Date.now() - this.last.at < verificationTtlMs;
  }

  remember(token: string, role: WebRole): void {
    this.last = { token, role, at: Date.now() };
  }

  forget(): void {
    this.last = null;
  }
}

/**
 * Guardia de las áreas web por rol. Comprueba la sesión local y confirma el rol con `GET /auth/perfil`
 * (como máximo una vez por minuto por sesión). La autorización real la aplica el backend en cada endpoint.
 */
export const requireWebRole = (expectedRole: WebRole): CanActivateChildFn => async (_route, state) => {
  const sessions = inject(WebSessionService);
  const verification = inject(RoleVerification);
  const router = inject(Router);
  const login = router.createUrlTree(['/servicios'], {
    queryParams: { acceso: 'login', destino: state.url },
  });
  const account = sessions.session();
  if (account?.usuario.rol !== expectedRole) {
    const ownRole = account?.usuario.rol;
    return isWebRole(ownRole) ? router.parseUrl(roleHome[ownRole]) : login;
  }

  const token = account.accessToken;
  if (verification.isFresh(token, expectedRole)) return true;

  showWebStartup();
  try {
    const response = await webRequest('auth/perfil', { token });
    if ([401, 403, 404].includes(response.status)) sessions.expire(token);
    if (!response.ok) return login;

    const payload: unknown = await response.json();
    const data = isRecord(payload) ? payload['data'] : undefined;
    const role = isRecord(data) && typeof data['rol'] === 'string' ? data['rol'] : null;
    if (role !== expectedRole) {
      sessions.expire(token);
      verification.forget();
      return login;
    }
    if (sessions.session()?.accessToken !== token) return login;
    verification.remember(token, expectedRole);
    return true;
  } catch {
    return login;
  }
};
