import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { NaviportApiService } from './naviport-api.service';

const ROLE_HOME_ROUTES: Record<string, string> = {
  cliente: '/cliente/inicio',
  operador: '/operador/inicio',
  gerente: '/gerente/dashboard',
  admin: '/admin/buques',
};

function requireMobileRole(
  expectedRole: 'cliente' | 'operador',
): CanActivateFn & CanActivateChildFn {
  return () => {
    const api = inject(NaviportApiService);
    const router = inject(Router);
    const loginPath = Capacitor.isNativePlatform() ? '/login' : '/login-movil';

    const token = api.getToken();
    const user = api.getStoredUser();
    const role = typeof user?.rol === 'string' ? user.rol : null;

    if (!token || !role) {
      return router.createUrlTree([loginPath]);
    }

    if (role === expectedRole) {
      return true;
    }

    return router.createUrlTree([ROLE_HOME_ROUTES[role] ?? loginPath]);
  };
}

export const requireMobileClient = requireMobileRole('cliente');
export const requireMobileOperator = requireMobileRole('operador');
