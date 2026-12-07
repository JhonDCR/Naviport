import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';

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

export class NaviportApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'NaviportApiError';
  }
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
  private get apiUrl(): string {
    if (!Capacitor.isNativePlatform()) return environment.apiUrl;
    if (!environment.nativeApiUrl) {
      throw new Error('Configura nativeApiUrl con la URL accesible del backend para la app móvil.');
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

  setSession(accessToken: string, usuario: unknown): void {
    localStorage.setItem('naviport_access_token', accessToken);
    localStorage.setItem('naviport_usuario', JSON.stringify(usuario));
  }

  clearSession(): void {
    try {
      localStorage.removeItem('naviport_access_token');
      localStorage.removeItem('naviport_usuario');
    } catch {
      // Storage may be unavailable.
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
      return null;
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

  async logout(): Promise<void> {
    try {
      if (this.getToken()) {
        await this.post('/auth/logout', {});
      }
    } finally {
      this.clearSession();
    }
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getToken();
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
      if (response.status === 401) {
        this.clearSession();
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
}
