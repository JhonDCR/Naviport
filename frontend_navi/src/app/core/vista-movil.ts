import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { NaviportApiService } from './naviport-api.service';

/**
 * Pantalla táctil y estrecha: teléfono real o la vista de dispositivo de las
 * herramientas de desarrollo. Una ventana de escritorio angosta sigue viendo la web.
 */
export const MOBILE_VIEWPORT_QUERY = '(max-width: 820px) and (pointer: coarse)';

const MOBILE_HOMES: Record<string, string> = {
  cliente: '/cliente/inicio',
  operador: '/operador/inicio',
};

export function mobileViewportQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_VIEWPORT_QUERY)
    : null;
}

export function prefersMobileUi(): boolean {
  return Capacitor.isNativePlatform() || (mobileViewportQuery()?.matches ?? false);
}

/** Inicio móvil según la sesión guardada: el inicio del rol o la introducción. */
export function mobileStartUrl(token: string | null, role: unknown): string {
  return token && typeof role === 'string' && MOBILE_HOMES[role] ? MOBILE_HOMES[role] : '/introduccion';
}

export function currentMobileStartUrl(): string {
  const api = inject(NaviportApiService);
  return mobileStartUrl(api.getToken(), api.getStoredUser()?.rol);
}

/** Las páginas públicas de la web ceden el paso a la app móvil en pantallas móviles. */
export const redirectMobileViewport: CanActivateFn = () =>
  prefersMobileUi() ? inject(Router).parseUrl(currentMobileStartUrl()) : true;

/** Rutas públicas de la web que, en vista móvil, se sustituyen por la app. */
export const PUBLIC_WEB_PATHS = [
  '/servicios',
  '/rutas-maritimas',
  '/seguimiento-maritimo',
  '/preparar-embarque',
  '/operacion-de-flota',
  '/contenedores',
  '/privacidad',
  '/portal-cliente',
];

export function isPublicWebUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path === '/' || PUBLIC_WEB_PATHS.some((base) => path === base || path.startsWith(`${base}/`));
}
