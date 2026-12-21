import { Injectable, signal } from '@angular/core';
import { FORCED_VIEW_KEY, olvidarSesionConfirmada } from '../../core/sesion-movil';
import { webRequest } from '../shared/api/web-api';

interface WebAccount {
  id?: string;
  nombre: string;
  correo: string;
  rol: string;
}

interface LoginResponse {
  accessToken: string;
  usuario: WebAccount;
}

const managerSessionKey = 'naviport.manager-session';
const adminSessionKey = 'naviport.admin-session';
const clientSessionKey = 'naviport.client-session';

@Injectable({ providedIn: 'root' })
export class WebSessionService {
  private readonly current = signal<LoginResponse | null>(this.restoreSession());

  readonly session = this.current.asReadonly();

  start(session: LoginResponse): void {
    this.setSession(session);
  }

  updateAccount(changes: Partial<Pick<WebAccount, 'nombre'>>): void {
    const active = this.current();
    if (active) this.setSession({ ...active, usuario: { ...active.usuario, ...changes } });
  }

  expire(token: string): boolean {
    if (this.current()?.accessToken !== token) return false;
    this.setSession(null);
    return true;
  }

  /**
   * Cierra la sesión web y también la de la app móvil del navegador (token, usuario, su verificación en caché)
   * y el forzado de vista de la pestaña: así, al pasar a la vista móvil no se entra con la cuenta anterior.
   * Si la app tenía otro token, también se revoca en la API.
   */
  async signOut(options: { keepForcedView?: boolean } = {}): Promise<void> {
    const active = this.current();
    const mobileToken = this.endMobileSession(options.keepForcedView ?? false);
    if (mobileToken && mobileToken !== active?.accessToken) {
      void webRequest('auth/logout', { token: mobileToken, method: 'POST' }).catch(() => undefined);
    }
    if (!active) return;

    this.setSession(null);
    const response = await webRequest('auth/logout', { token: active.accessToken, method: 'POST' });
    if (!response.ok && response.status !== 401) throw new Error('Logout failed');
  }

  /**
   * Borra la sesión móvil guardada; devuelve el token móvil que había. El forzado de vista se conserva solo al
   * cambiar de vista (`?vista=movil` debe seguir vigente); al cerrar sesión de verdad se borra.
   */
  private endMobileSession(keepForcedView: boolean): string | null {
    olvidarSesionConfirmada();
    try {
      const token = localStorage.getItem('naviport_access_token');
      localStorage.removeItem('naviport_access_token');
      localStorage.removeItem('naviport_usuario');
      if (!keepForcedView) sessionStorage.removeItem(FORCED_VIEW_KEY);
      return token;
    } catch {
      return null;
    }
  }

  private restoreSession(): LoginResponse | null {
    try {
      return this.restoreRoleSession(adminSessionKey, 'admin')
        ?? this.restoreRoleSession(managerSessionKey, 'gerente')
        ?? this.restoreRoleSession(clientSessionKey, 'cliente');
    } catch {
      return null;
    }
  }

  private restoreRoleSession(key: string, role: string): LoginResponse | null {
    try {
      const stored = sessionStorage.getItem(key);
      if (!stored) return null;
      const saved = JSON.parse(stored) as LoginResponse | null;
      if (typeof saved?.accessToken === 'string' && saved.accessToken && saved.usuario?.rol === role
        && typeof saved.usuario.nombre === 'string' && typeof saved.usuario.correo === 'string') {
        return saved;
      }
    } catch {
      return null;
    }
    return null;
  }

  private setSession(session: LoginResponse | null): void {
    try {
      if (session?.usuario.rol === 'gerente') {
        sessionStorage.setItem(managerSessionKey, JSON.stringify(session));
        sessionStorage.removeItem(adminSessionKey);
        sessionStorage.removeItem(clientSessionKey);
      } else if (session?.usuario.rol === 'admin') {
        sessionStorage.setItem(adminSessionKey, JSON.stringify(session));
        sessionStorage.removeItem(managerSessionKey);
        sessionStorage.removeItem(clientSessionKey);
      } else if (session?.usuario.rol === 'cliente') {
        sessionStorage.setItem(clientSessionKey, JSON.stringify(session));
        sessionStorage.removeItem(managerSessionKey);
        sessionStorage.removeItem(adminSessionKey);
      } else {
        sessionStorage.removeItem(managerSessionKey);
        sessionStorage.removeItem(adminSessionKey);
        sessionStorage.removeItem(clientSessionKey);
      }
    } catch {
      // Access works in memory when the browser blocks storage.
    }
    this.current.set(session);
  }
}
