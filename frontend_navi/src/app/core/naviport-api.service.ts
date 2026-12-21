import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';
import { WebSessionService } from '../web/acceso/web-session.service';
import { registrarError } from './registro-errores';
import { esRolMovil, FORCED_VIEW_KEY, olvidarSesionConfirmada } from './sesion-movil';

export const ROLE_HOME_ROUTES: Record<string, string> = {
  cliente: '/cliente/inicio',
  operador: '/operador/inicio',
  gerente: '/gerente/dashboard',
  admin: '/admin/buques',
};

export function getRoleHomeRoute(role?: string | null): string | null {
  return role && role in ROLE_HOME_ROUTES ? ROLE_HOME_ROUTES[role] : null;
}

interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
}

export interface StoredUser {
  id?: string;
  rol?: string;
  nombre?: string;
  correo?: string;
}

/** Misma cuenta: por id si ambos lo tienen; si no, por correo. Sin datos para comparar, se da por buena. */
function sameAccount(a: StoredUser, b: StoredUser): boolean {
  if (a.id && b.id) return a.id === b.id;
  if (a.correo && b.correo) return a.correo.trim().toLowerCase() === b.correo.trim().toLowerCase();
  return true;
}

export class NaviportApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'NaviportApiError';
  }
}

/** El servidor no respondió dentro del tiempo de espera. Cuenta como fallo de red (ver `isNetworkError`). */
export class NaviportTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super('El servidor no respondió a tiempo.');
    this.name = 'NaviportTimeoutError';
  }
}

/** Tiempo de espera de una petición normal y de una subida de archivos (fotos de inspección). */
export const REQUEST_TIMEOUT_MS = 15_000;
export const UPLOAD_TIMEOUT_MS = 60_000;
/** Pausa antes del único reintento de una lectura (GET) que falló por la red. */
export const GET_RETRY_DELAY_MS = 800;

function isFetchFailure(error: unknown): boolean {
  return error instanceof TypeError || error instanceof NaviportTimeoutError;
}

export function resolveApiMediaUrl(
  path: string | null | undefined,
  apiUrl: string,
  pageUrl: string,
): string | null {
  if (!path) return null;

  try {
    const apiBase = new URL(apiUrl, pageUrl);
    const mediaUrl = new URL(path, apiBase.origin);
    if (mediaUrl.origin !== apiBase.origin || !mediaUrl.pathname.startsWith('/uploads/')) {
      return null;
    }
    return mediaUrl.href;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class NaviportApiService {
  private readonly router = inject(Router);
  private readonly webSession = inject(WebSessionService);

  private get apiUrl(): string {
    if (!Capacitor.isNativePlatform()) return environment.apiUrl;
    if (!environment.nativeApiUrl) {
      throw new Error('Falta la URL de la API para la app: compílala con «npm run build:android -- --api=https://…».');
    }
    return environment.nativeApiUrl.replace(/\/+$/, '');
  }

  getToken(): string | null {
    try {
      const token = localStorage.getItem('naviport_access_token');
      if (token) return token;
      if (!localStorage.getItem('naviport_usuario')) {
        return this.readWebSessionFallback()?.accessToken ?? null;
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Solo la sesión de la app móvil (localStorage), sin el respaldo de la sesión web. La usan el guard y las
   * pantallas de acceso móviles; `getToken()` conserva el respaldo para lo que comparte la web.
   *
   * - Solo vale para Cliente u Operador: una sesión móvil de Gerencia o Administración (de versiones
   *   anteriores) se descarta.
   * - Si en esta pestaña hay una sesión web de otra cuenta, la móvil no se usa aquí: una pestaña trabaja con
   *   una sola cuenta, y así no aparece la cuenta anterior al cambiar de vista. No se borra, porque puede ser la
   *   de otra pestaña.
   */
  getMobileSession(): { token: string; user: StoredUser } | null {
    try {
      const token = localStorage.getItem('naviport_access_token');
      const raw = localStorage.getItem('naviport_usuario');
      if (!token || !raw) return null;
      const user = JSON.parse(raw) as unknown;
      if (!user || typeof user !== 'object' || typeof (user as StoredUser).rol !== 'string') return null;
      if (!esRolMovil((user as StoredUser).rol)) {
        this.discardMobileSession();
        return null;
      }
      const web = this.getWebAccount();
      if (web && !sameAccount(web, user as StoredUser)) return null;
      return { token, user: user as StoredUser };
    } catch {
      return null;
    }
  }

  /** Cuenta de la sesión web de esta pestaña (Cliente, Gerencia o Administración), si hay una. */
  getWebAccount(): StoredUser | null {
    try {
      return this.webSession.session()?.usuario ?? null;
    } catch {
      return null;
    }
  }

  private discardMobileSession(): void {
    olvidarSesionConfirmada();
    try {
      localStorage.removeItem('naviport_access_token');
      localStorage.removeItem('naviport_usuario');
    } catch {
      // Storage may be unavailable.
    }
  }

  /** Usuario de la sesión móvil, sin el respaldo web: es el que muestran las pantallas de la app. */
  getMobileUser(): StoredUser | null {
    return this.getMobileSession()?.user ?? null;
  }

  getStoredUser(): StoredUser | null {
    try {
      const raw = localStorage.getItem('naviport_usuario');
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object') {
          return parsed as StoredUser;
        }
      }
      if (!localStorage.getItem('naviport_access_token')) {
        return this.readWebSessionFallback()?.usuario ?? null;
      }
    } catch {
      return null;
    }
    return null;
  }

  getMediaUrl(path?: string | null): string | null {
    try {
      return resolveApiMediaUrl(path, this.apiUrl, window.location.href);
    } catch {
      return null;
    }
  }

  /**
   * Abre la sesión tras el login desde la app. Cliente y Operador quedan con sesión móvil; Gerencia y
   * Administración, no (no tienen app móvil). Los roles con web (Cliente, Gerencia, Administración) la comparten
   * con la web de esta pestaña; para el Operador se cierra la sesión web de otra cuenta que hubiera en ella.
   */
  startSession(session: { accessToken: string; usuario: { id: string; rol: string; nombre: string; correo: string } }): void {
    const role = session.usuario.rol;
    if (esRolMovil(role)) {
      this.setSession(session.accessToken, session.usuario);
    } else {
      this.discardMobileSession();
    }
    if (['cliente', 'gerente', 'admin'].includes(role)) {
      this.webSession.start(session);
    } else {
      const web = this.webSession.session();
      if (web && !sameAccount(web.usuario, session.usuario)) this.webSession.expire(web.accessToken);
    }
  }

  setSession(accessToken: string, usuario: unknown): void {
    localStorage.setItem('naviport_access_token', accessToken);
    localStorage.setItem('naviport_usuario', JSON.stringify(usuario));
  }

  clearSession(): void {
    olvidarSesionConfirmada();
    try {
      localStorage.removeItem('naviport_access_token');
      localStorage.removeItem('naviport_usuario');
    } catch {
      // Storage may be unavailable.
    }
    try {
      const activeWebSession = this.webSession.session();
      if (activeWebSession) {
        this.webSession.expire(activeWebSession.accessToken);
      }
    } catch {
      // Web session cleanup is best-effort.
    }
    try {
      sessionStorage.removeItem('naviport.web-session');
      sessionStorage.removeItem('naviport.client-session');
      sessionStorage.removeItem('naviport.manager-session');
      sessionStorage.removeItem('naviport.admin-session');
    } catch {
      // Storage may be unavailable.
    }
  }

  private readWebSessionFallback(): { accessToken?: string; usuario?: StoredUser } | null {
    try {
      const keys = [
        'naviport.web-session',
        'naviport.client-session',
        'naviport.manager-session',
        'naviport.admin-session',
      ];
      for (const key of keys) {
        const raw = sessionStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as { accessToken?: unknown; usuario?: unknown } | null;
        if (parsed && typeof parsed === 'object') {
          return {
            accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : undefined,
            usuario:
              parsed.usuario && typeof parsed.usuario === 'object'
                ? (parsed.usuario as StoredUser)
                : undefined,
          };
        }
      }
    } catch {
      // Storage may be unavailable; fall back to in-memory web session below.
    }

    const activeWebSession = this.webSession.session();
    if (activeWebSession) {
      return {
        accessToken: activeWebSession.accessToken,
        usuario: activeWebSession.usuario,
      };
    }

    return null;
  }

  async get<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  async postFormData<T>(path: string, body: FormData): Promise<T> {
    return this.request<T>(path, {
      method: 'POST',
      body,
    });
  }

  async patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  /**
   * Cierra toda sesión de la pestaña (móvil y web, cualquier rol) al pasar de la web a la vista móvil. El borrado
   * local es síncrono y va primero: nada de la cuenta anterior sobrevive aunque la revocación en la API falle o
   * tarde. Conserva `naviport_vista` (si lo hay, es lo que mantiene la vista móvil forzada).
   */
  async endAllSessionsForViewChange(): Promise<void> {
    // `signOut` borra primero (sin esperar a la red) y revoca después cada token distinto que hubiera.
    await this.webSession.signOut({ keepForcedView: true }).catch((error) => registrarError('cambio-de-vista', error));
  }

  async logout(): Promise<void> {
    try {
      if (this.mobileToken()) {
        await this.post('/auth/logout', {});
      }
    } finally {
      this.clearSession();
      // Al salir, la siguiente persona ve la detección automática de vista, no el forzado de esta pestaña.
      try {
        sessionStorage.removeItem(FORCED_VIEW_KEY);
      } catch {
        // Storage may be unavailable.
      }
    }
  }

  /**
   * Petición con tiempo de espera. Una lectura (GET) que falla por la red se reintenta una vez; las escrituras
   * no se reintentan aquí, porque repetirlas podría duplicar datos (la cola de inspecciones lo maneja aparte).
   */
  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const method = (init.method ?? 'GET').toUpperCase();
    try {
      return await this.send<T>(path, init);
    } catch (error) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (method !== 'GET' || offline || !isFetchFailure(error)) {
        this.logFailure(method, path, error);
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, GET_RETRY_DELAY_MS));
      try {
        return await this.send<T>(path, init);
      } catch (retryError) {
        this.logFailure(method, path, retryError, true);
        throw retryError;
      }
    }
  }

  /** Solo se registran los fallos de red y los errores del servidor (5xx); un 4xx es una respuesta esperada. */
  private logFailure(method: string, path: string, error: unknown, retried = false): void {
    const status = error instanceof NaviportApiError ? error.status : null;
    if (status !== null && status < 500) return;
    registrarError('api', error, { metodo: method, ruta: path.split('?')[0], estado: status, reintentada: retried });
  }

  private async send<T>(path: string, init: RequestInit): Promise<T> {
    const isUpload = typeof FormData !== 'undefined' && init.body instanceof FormData;
    const timeoutMs = isUpload ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const outer = init.signal;
    const abortFromOuter = () => controller.abort();
    outer?.addEventListener('abort', abortFromOuter, { once: true });
    try {
      return await this.sendOnce<T>(path, { ...init, signal: controller.signal });
    } catch (error) {
      if (timedOut) throw new NaviportTimeoutError(timeoutMs);
      throw error;
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', abortFromOuter);
    }
  }

  /** Token de la sesión móvil (localStorage), sin el respaldo de la sesión web. */
  private mobileToken(): string | null {
    try {
      return localStorage.getItem('naviport_access_token');
    } catch {
      return null;
    }
  }

  private async sendOnce<T>(path: string, init: RequestInit): Promise<T> {
    // Las peticiones de la app solo usan la sesión móvil. Sin ella no se pide nada protegido a la API:
    // se responde como un 401 y se va al login, sin tocar la sesión que tenga el portal web en la pestaña.
    const token = this.mobileToken();
    if (!token && !this.isAuthEndpoint(path)) {
      olvidarSesionConfirmada();
      try {
        localStorage.removeItem('naviport_usuario');
      } catch {
        // Storage may be unavailable.
      }
      this.redirectToLoginIfNeeded();
      throw new NaviportApiError(401, 'Inicia sesión para continuar.');
    }
    const headers = new Headers(init.headers);
    if (init.body && !(typeof FormData !== 'undefined' && init.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${this.apiUrl}${path}`, {
      ...init,
      headers,
    });

    if (!response.ok) {
      if (response.status === 401 && !this.isAuthEndpoint(path)) {
        this.clearSession();
        this.redirectToLoginIfNeeded();
      }
      let message = `Error ${response.status}`;
      try {
        const error = (await response.json()) as ApiEnvelope<unknown>;
        message = error.message ?? message;
      } catch {
        // Keep the HTTP status as the fallback message.
      }
      throw new NaviportApiError(response.status, message);
    }

    const payload = (await response.json()) as T | ApiEnvelope<T>;
    if (
      payload &&
      typeof payload === 'object' &&
      'data' in payload &&
      (payload as ApiEnvelope<T>).data !== undefined
    ) {
      return (payload as ApiEnvelope<T>).data as T;
    }
    return payload as T;
  }

  private isAuthEndpoint(path: string): boolean {
    const pathname = path.split(/[?#]/)[0].replace(/\/+$/, '');
    const normalized = pathname.startsWith('/') ? pathname : `/${pathname}`;
    return (
      normalized === '/auth/login' ||
      normalized === '/auth/registro' ||
      normalized === '/auth/google'
    );
  }

  private redirectToLoginIfNeeded(): void {
    const currentUrl = this.router.url || '';
    if (
      currentUrl.startsWith('/login') ||
      currentUrl.startsWith('/login-movil') ||
      currentUrl.startsWith('/servicios')
    ) {
      return;
    }
    const loginPath = Capacitor.isNativePlatform() ? '/login' : '/login-movil';
    void this.router.navigateByUrl(loginPath, { replaceUrl: true });
  }
}
