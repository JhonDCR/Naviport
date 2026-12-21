import { DestroyRef, inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { getRoleHomeRoute, NaviportApiError, NaviportApiService } from './naviport-api.service';
import { mobileLoginPath, prefersMobileUiAt } from './plataforma';
import { jwtExpired, recordarSesionConfirmada, type RolMovil, sesionConfirmada, sesionVerificadaEnEsteEquipo } from './sesion-movil';

/**
 * Guard de la app móvil. Exige la sesión de la app (no la del portal web), rechaza sin red un token vencido
 * y confirma la sesión con `GET /auth/perfil` como máximo una vez por minuto; hasta entonces no se abre el
 * shell. Sin conexión o con el servidor caído solo se entra con una sesión que la API ya aceptó en este
 * equipo, para que el operador pueda seguir trabajando sin red; una sesión nunca verificada va al login.
 */
function requireMobileRole(
  expectedRole: RolMovil,
): CanActivateFn & CanActivateChildFn {
  return async () => {
    const api = inject(NaviportApiService);
    const router = inject(Router);
    const login = router.createUrlTree([mobileLoginPath()]);

    const session = api.getMobileSession();
    if (!session) return login;
    if (jwtExpired(session.token)) {
      api.clearSession();
      return login;
    }

    const role = session.user.rol;
    if (role !== expectedRole) {
      return router.createUrlTree([getRoleHomeRoute(role) ?? mobileLoginPath()]);
    }
    if (sesionConfirmada(session.token)) return true;

    try {
      const profile = await api.get<{ rol?: string } | null>('/auth/perfil');
      if (profile?.rol && profile.rol !== expectedRole) {
        api.clearSession();
        return login;
      }
      // Si mientras tanto se cerró o cambió la sesión, no se da por buena.
      if (api.getMobileSession()?.token !== session.token) return login;
      recordarSesionConfirmada(session.token);
      return true;
    } catch (error) {
      if (error instanceof NaviportApiError && [401, 403, 404].includes(error.status)) {
        api.clearSession();
        return login;
      }
      // Sin poder verificar ahora: solo vale una sesión ya verificada aquí. No se borra la otra, para
      // que pueda entrar al volver la conexión.
      return sesionVerificadaEnEsteEquipo(session.token) ? true : login;
    }
  };
}

export const requireMobileClient = requireMobileRole('cliente');
export const requireMobileOperator = requireMobileRole('operador');

/** Cada cuánto revisa el shell que la sesión siga en el almacenamiento (leer localStorage no usa la red). */
export const SESSION_WATCH_MS = 5_000;

/**
 * Vigila la sesión móvil mientras el shell está abierto: el guard solo corre al navegar. Si la sesión se borra
 * (cierre en otra pestaña, almacenamiento limpiado), vence o cambia de rol, sale de la pantalla al instante.
 * Se llama en el constructor de cada shell. Revisa al volver a la pestaña o a la app, al cambiar el
 * almacenamiento en otra pestaña y cada pocos segundos.
 */
export function watchMobileSession(expectedRole: RolMovil): void {
  const api = inject(NaviportApiService);
  const router = inject(Router);
  let leaving = false;

  const check = () => {
    // Solo mientras se ve este shell (Ionic puede conservar la página en su pila tras salir de ella).
    if (leaving || !router.url.startsWith(`/${expectedRole}`)) return;
    const session = api.getMobileSession();
    let target: string | null = null;
    if (!session) {
      target = mobileLoginPath();
    } else if (jwtExpired(session.token)) {
      api.clearSession();
      target = mobileLoginPath();
    } else if (session.user.rol !== expectedRole) {
      target = getRoleHomeRoute(session.user.rol) ?? mobileLoginPath();
    }
    if (!target) return;
    leaving = true;
    void router.navigateByUrl(target, { replaceUrl: true }).finally(() => {
      leaving = false;
    });
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') check();
  };

  window.addEventListener('storage', check);
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', onVisible);
  const timer = setInterval(check, SESSION_WATCH_MS);
  inject(DestroyRef).onDestroy(() => {
    window.removeEventListener('storage', check);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  });
}

/**
 * Equivalente en el portal web de una ruta del Cliente móvil, conservando la subruta:
 * inicio → `/portal-cliente`, seguimiento → envíos, detalle → envío, cotizaciones y perfil (o soporte).
 */
export function portalClienteUrlFor(mobileUrl: string): string {
  const [path, query = ''] = mobileUrl.split('#')[0].split('?');
  const params = new URLSearchParams(query);
  const parts = path.split('/').filter(Boolean).slice(1); // sin «cliente»
  const [section, id] = parts;
  switch (section) {
    case 'seguimiento':
      return '/portal-cliente/envios';
    case 'detalle':
      return id ? `/portal-cliente/envios/${encodeURIComponent(decodeURIComponent(id))}` : '/portal-cliente/envios';
    case 'cotizaciones':
      return '/portal-cliente/cotizaciones';
    case 'perfil':
      return params.get('soporte') === '1' ? '/portal-cliente/soporte' : '/portal-cliente/perfil';
    default:
      return '/portal-cliente';
  }
}

/**
 * En el navegador, el Cliente en escritorio (o con `?vista=web`) va a su portal web; en un teléfono, con
 * `?vista=movil` o en la app nativa sigue en la app móvil. El Operador no tiene versión web.
 */
export const redirectClientToWebOnDesktop: CanActivateFn = (_route, state) =>
  prefersMobileUiAt(state.url) || inject(Router).parseUrl(portalClienteUrlFor(state.url));

/** La introducción es de la app: en escritorio (o con `?vista=web`) se muestra el sitio, nunca la columna móvil. */
export const redirectIntroToWebOnDesktop: CanActivateFn = (_route, state) =>
  prefersMobileUiAt(state.url) || inject(Router).parseUrl('/servicios');
