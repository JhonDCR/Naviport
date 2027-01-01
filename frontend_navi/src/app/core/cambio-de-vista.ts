import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { portalClienteUrlFor } from './mobile-auth.guard';
import { NaviportApiService } from './naviport-api.service';
import { cedeALaApp, isPublicWebUrl, mobileStartUrlFor, soloAppAt } from './plataforma';

/**
 * Reglas de la ruta al entrar o al cambiar entre la web y la vista móvil (pantalla, emulador o `?vista=`).
 *
 * Teléfono, tablet o ventana de ese ancho (sin forzar): las páginas públicas llevan directo a la app, sin pedir cuenta.
 * Con una cuenta web abierta se queda en la web, y los textos legales se leen en cualquier pantalla.
 *
 * Vista móvil forzada (`?vista=movil`):
 * - Las páginas públicas, `/portal-cliente/*`, `/gerente/*` y `/admin/*` van a `/introduccion`, con cualquier
 *   cuenta (también Gerencia y Administración). La introducción no navega sola; el acceso, al que lleva
 *   «comenzar», respeta la sesión móvil real (si la hay, entra a su inicio).
 * - Las rutas de la app (`/cliente`, `/operador`, `/introduccion`, el acceso) se quedan y las vigilan sus guards.
 *
 * Vista web:
 * - `/cliente/*` va a su pantalla de `/portal-cliente`.
 * - `/introduccion` y `/login-movil` van al panel de la cuenta web de la pestaña (portal, Gerencia o
 *   Administración). Sin cuenta web, la introducción va a `/servicios` y el acceso móvil se queda, porque es
 *   la entrada del Operador en escritorio.
 * - `/operador/*` se queda: el Operador no tiene versión web.
 */
export interface ContextoDeVista {
  /** Inicio móvil según la sesión móvil válida: el del rol o `/introduccion`. */
  mobileStart: string;
  mobileRole: string | null;
  webRole: string | null;
}

export function contextoDeVista(api: NaviportApiService): ContextoDeVista {
  return {
    mobileStart: mobileStartUrlFor(api),
    mobileRole: api.getMobileSession()?.user.rol ?? null,
    webRole: api.getWebAccount()?.rol ?? null,
  };
}

/** Inicio web de cada rol con panel web (el mismo que usan los guards de la web). */
const WEB_HOMES: Record<string, string> = { cliente: '/portal-cliente', gerente: '/gerente/inicio', admin: '/admin/inicio' };

const isWebPanel = (path: string) => /^\/(gerente|admin)(\/|$)/.test(path);

/** Pantallas de la app que no son una cuenta abierta: al pasar a móvil basta con cerrar la sesión, sin navegar. */
const isMobileEntry = (path: string) => /^\/(introduccion|login|login-movil)$/.test(path);

/**
 * Pasar de la web a la vista móvil es un cambio de contexto: se cierra toda sesión (Cliente, Operador,
 * Gerencia o Administración) para que ni la cuenta ni sus tokens aparezcan en la app. Devuelve a dónde ir.
 * El borrado local es síncrono; la revocación en la API sigue en segundo plano.
 */
export function cerrarSesionesAlPasarAMovil(api: NaviportApiService, url: string): string | null {
  void api.endAllSessionsForViewChange();
  const path = url.split(/[?#]/)[0] || '/';
  return isMobileEntry(path) ? null : '/introduccion';
}

/** A dónde debe ir `url` con esa vista; `null` si puede quedarse. */
export function destinoParaLaVista(url: string, movil: boolean, ctx: ContextoDeVista): string | null {
  const path = url.split(/[?#]/)[0] || '/';
  if (movil) return isWebPanel(path) || isPublicWebUrl(path) ? '/introduccion' : null;
  if (/^\/cliente(\/|$)/.test(path)) return portalClienteUrlFor(url);
  const webHome = ctx.webRole ? WEB_HOMES[ctx.webRole] ?? null : null;
  if (path === '/introduccion') return webHome ?? '/servicios';
  if (path === '/login-movil') return webHome;
  return null;
}

/**
 * Inicio de `/`, `/home` y rutas desconocidas. En un teléfono o tablet, el inicio del rol si dejó abierta su sesión en
 * la app y, si no, la introducción. En escritorio, o con una cuenta web abierta, el sitio.
 */
export function inicioSegunVista(): string {
  const api = inject(NaviportApiService);
  return soloAppAt('/') || cedeALaApp('/', !!api.getWebAccount()) ? mobileStartUrlFor(api) : '/servicios';
}

/**
 * Guard de las páginas públicas, `/portal-cliente`, `/gerente` y `/admin`: con la vista móvil forzada aplica las
 * reglas de arriba en lugar de abrir la web.
 */
export const seguirVistaMovil: CanActivateFn = (_route, state) => {
  const api = inject(NaviportApiService);
  if (!soloAppAt(state.url)) return !cedeALaApp(state.url, !!api.getWebAccount()) || inject(Router).parseUrl(mobileStartUrlFor(api));
  const destino = destinoParaLaVista(state.url, true, contextoDeVista(api));
  if (!destino) return true;
  // Salir de una página web hacia la app cierra la sesión (ver `cerrarSesionesAlPasarAMovil`).
  void api.endAllSessionsForViewChange();
  return inject(Router).parseUrl(destino);
};
