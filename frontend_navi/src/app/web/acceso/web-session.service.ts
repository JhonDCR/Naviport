import { Injectable, signal } from '@angular/core';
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

  async signOut(): Promise<void> {
    const active = this.current();
    if (!active) return;

    this.setSession(null);
    const response = await webRequest('auth/logout', { token: active.accessToken, method: 'POST' });
    if (!response.ok && response.status !== 401) throw new Error('Logout failed');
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
