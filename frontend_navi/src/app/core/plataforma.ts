import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import type { NaviportApiService } from './naviport-api.service';
import { esRolMovil, FORCED_VIEW_KEY, type RolMovil, vigente } from './sesion-movil';

/** Ancho de una tablet en vertical: desde aquí hacia abajo se ve la app, también al encoger la ventana. */
export const ANCHO_DE_TABLET = 820;

/**
 * Cualquier ventana de hasta el ancho de una tablet, o una pantalla táctil compacta en cualquier orientación: teléfono en vertical u horizontal,
 * tablet pequeña o la vista de dispositivo de las herramientas de desarrollo.
 * `hover: none` deja fuera las laptops táctiles y las tablets con trackpad: tienen un puntero
 * que se posa sobre la pantalla, así que siguen viendo la web mientras la ventana pase del ancho de una tablet.
 */
export const MOBILE_VIEWPORT_QUERY =
  `(max-width: ${ANCHO_DE_TABLET}px), (pointer: coarse) and (hover: none) and (max-width: 1024px), (pointer: coarse) and (hover: none) and (max-height: 500px)`;

/**
 * Forzado manual: `?vista=movil` o `?vista=web`. Se guarda en la pestaña (sessionStorage); `?vista=auto`,
 * cerrar la pestaña o cerrar sesión vuelven a la detección automática.
 */
export { FORCED_VIEW_KEY };
export type ForcedView = 'movil' | 'web';

const MOBILE_HOMES: Record<RolMovil, string> = {
  cliente: '/cliente/inicio',
  operador: '/operador/inicio',
};

/** Teléfonos y envoltorios WebView se anuncian como móviles aunque se manejen con ratón. */
const MOBILE_USER_AGENT = /Android.+Mobile|iPhone|iPod|Windows Phone|IEMobile|Opera Mini|\bMobile\b/i;

export function isMobileUserAgent(userAgent: string, uaDataMobile?: boolean): boolean {
  return uaDataMobile === true || MOBILE_USER_AGENT.test(userAgent);
}

export interface MobileUiSignals {
  native: boolean;
  forced: ForcedView | null;
  userAgent: string;
  uaDataMobile?: boolean;
  compactTouch: boolean;
}

/** Decide qué experiencia ver. El forzado manda; después, app nativa, agente móvil o pantalla táctil compacta. */
export function decideMobileUi(signals: MobileUiSignals): boolean {
  if (signals.native) return true;
  if (signals.forced) return signals.forced === 'movil';
  return isMobileUserAgent(signals.userAgent, signals.uaDataMobile) || signals.compactTouch;
}

export function parseForcedView(value: unknown): ForcedView | null {
  return value === 'movil' || value === 'web' ? value : null;
}

/**
 * Lee `?vista=` (de `search`, o de la URL de la página) y lo recuerda en la pestaña, o el forzado guardado
 * antes. Los guards pasan la URL de destino, porque durante la navegación la de la página aún es la anterior.
 */
export function forcedView(search?: string): ForcedView | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromUrl = new URLSearchParams(search ?? window.location.search).get('vista');
    if (fromUrl === 'auto') {
      sessionStorage.removeItem(FORCED_VIEW_KEY);
      return null;
    }
    const parsed = parseForcedView(fromUrl);
    if (parsed) {
      sessionStorage.setItem(FORCED_VIEW_KEY, parsed);
      return parsed;
    }
    return parseForcedView(sessionStorage.getItem(FORCED_VIEW_KEY));
  } catch {
    return null;
  }
}

export function mobileViewportQuery(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(MOBILE_VIEWPORT_QUERY)
    : null;
}

export function prefersMobileUi(search?: string): boolean {
  const nav = typeof navigator !== 'undefined'
    ? (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
    : null;
  return decideMobileUi({
    native: Capacitor.isNativePlatform(),
    forced: forcedView(search),
    userAgent: nav?.userAgent ?? '',
    uaDataMobile: nav?.userAgentData?.mobile,
    compactTouch: mobileViewportQuery()?.matches ?? false,
  });
}

/**
 * La decisión «app móvil o web» como señal. Solo cambia cuando cambia la decisión (no en cada
 * evento de tamaño), así que quien la lea no se vuelve a pintar sin motivo.
 */
@Injectable({ providedIn: 'root' })
export class PlataformaService {
  private readonly decision = signal(prefersMobileUi());
  readonly modoMovil = this.decision.asReadonly();

  constructor() {
    const destroyRef = inject(DestroyRef);
    // Un `?vista=movil|web|auto` cambia la decisión al navegar, no solo el tamaño de la pantalla.
    const navigation = inject(Router, { optional: true })?.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.decision.set(prefersMobileUiAt(event.urlAfterRedirects));
    });
    destroyRef.onDestroy(() => navigation?.unsubscribe());
    const query = mobileViewportQuery();
    if (!query) return;
    const update = () => this.decision.set(prefersMobileUi());
    query.addEventListener('change', update);
    destroyRef.onDestroy(() => query.removeEventListener('change', update));
  }
}

/** Inicio de la app móvil para un rol con experiencia móvil; `null` para Gerencia y Administración. */
export function mobileHomeFor(role: unknown): string | null {
  return esRolMovil(role) ? MOBILE_HOMES[role] : null;
}

/** Pantalla de acceso de la app móvil: `/login` en la app nativa y `/login-movil` en el navegador. */
export function mobileLoginPath(): string {
  return Capacitor.isNativePlatform() ? '/login' : '/login-movil';
}

/**
 * Inicio móvil según la sesión guardada: el inicio del rol (su guard la verifica antes de mostrar nada) o,
 * sin sesión móvil vigente, la introducción, que lleva al login.
 */
export function mobileStartUrl(token: string | null, role: unknown): string {
  return (token && mobileHomeFor(role)) || '/introduccion';
}

/** Inicio móvil con la sesión de la app (no la del portal web) y solo si su token sigue vigente. */
export function mobileStartUrlFor(api: NaviportApiService): string {
  const session = vigente(api.getMobileSession());
  return mobileStartUrl(session?.token ?? null, session?.user.rol);
}

/**
 * `prefersMobileUi()` para una ruta de destino: los guards la ven antes de que cambie la barra de direcciones,
 * así que el `?vista=` se lee de la URL de destino. En la app nativa siempre es `true`.
 */
export function prefersMobileUiAt(targetUrl: string): boolean {
  if (Capacitor.isNativePlatform()) return true;
  const query = targetUrl.split('#')[0].split('?')[1] ?? '';
  return prefersMobileUi(query ? `?${query}` : undefined);
}

/**
 * `true` si la vista móvil está forzada: en la app nativa o con `?vista=movil`. Entonces también ceden los paneles web
 * y se cierra la sesión. En una pantalla pequeña sin forzar decide `cedeALaApp`.
 */
export function soloAppAt(targetUrl: string): boolean {
  if (Capacitor.isNativePlatform()) return true;
  const query = targetUrl.split('#')[0].split('?')[1] ?? '';
  return forcedView(query ? `?${query}` : undefined) === 'movil';
}

/** Rutas públicas de la web que, con la vista móvil forzada, se sustituyen por la app. */
export const PUBLIC_WEB_PATHS = [
  '/servicios',
  '/rutas-maritimas',
  '/seguimiento-maritimo',
  '/preparar-embarque',
  '/operacion-de-flota',
  '/contenedores',
  '/privacidad',
  '/terminos',
  '/seguridad',
  '/portal-cliente',
];

/** Textos legales: se abren desde enlaces compartidos, así que se leen en cualquier pantalla. */
const LEGALES = ['/privacidad', '/terminos', '/seguridad'];

/**
 * `true` si una página pública debe dejar su sitio a la app por el tamaño de la pantalla. Quien tiene abierta una
 * cuenta web sigue en la web: encoger la ventana no debe sacar a nadie de su trabajo. `?vista=web` también la conserva.
 */
export function cedeALaApp(targetUrl: string, hayCuentaWeb: boolean): boolean {
  const path = targetUrl.split(/[?#]/)[0];
  return !hayCuentaWeb && isPublicWebUrl(path) && !LEGALES.includes(path) && prefersMobileUiAt(targetUrl);
}

export function isPublicWebUrl(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return path === '/' || PUBLIC_WEB_PATHS.some((base) => path === base || path.startsWith(`${base}/`));
}
