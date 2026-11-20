import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
}

@Injectable({ providedIn: 'root' })
export class NaviportApiService {
  private readonly apiUrl = environment.apiUrl;

  getToken(): string | null {
    return localStorage.getItem('naviport_access_token');
  }

  setSession(accessToken: string, usuario: unknown): void {
    localStorage.setItem('naviport_access_token', accessToken);
    localStorage.setItem('naviport_usuario', JSON.stringify(usuario));
  }

  clearSession(): void {
    localStorage.removeItem('naviport_access_token');
    localStorage.removeItem('naviport_usuario');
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

  async patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = this.getToken();
    const headers = new Headers(init.headers);
    if (init.body) {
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
      let message = `Error ${response.status}`;
      try {
        const error = (await response.json()) as ApiEnvelope<unknown>;
        message = error.message ?? message;
      } catch {
        // Keep the HTTP status as the fallback message.
      }
      throw new Error(message);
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
