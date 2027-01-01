import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from './web-api';

/** Respuesta no exitosa de la API, con su código HTTP. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

interface CallOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

/** Mensaje de la API; las validaciones llegan como lista. */
function errorMessage(payload: unknown): string {
  const message = isRecord(payload) ? payload['message'] : undefined;
  const text = Array.isArray(message) ? message.filter(item => typeof item === 'string').join(' ') : message;
  return typeof text === 'string' && text.trim() ? text : 'No pudimos completar la acción. Revisa la conexión y vuelve a intentarlo.';
}

/**
 * Llamadas con la sesión activa. Un 401 cierra la sesión y lleva al acceso, con la página actual como destino;
 * cualquier otra respuesta no exitosa se lanza como `ApiError`.
 */
@Injectable({ providedIn: 'root' })
export class SessionApi {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);

  async call(path: string, options: CallOptions = {}): Promise<unknown> {
    const token = this.sessions.session()?.accessToken;
    if (!token) throw new ApiError('Inicia sesión para continuar.', 401);
    const response = await webRequest(path, { ...options, token });
    if (response.status === 401 && this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], { queryParams: { acceso: 'login', destino: this.router.url }, replaceUrl: true });
    }
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      throw new ApiError(errorMessage(payload), response.status);
    }
    return readWebData(response);
  }

  /** Lista de registros; lo que no sea un objeto se descarta. */
  async list(path: string, signal?: AbortSignal): Promise<Record<string, unknown>[]> {
    const data = await this.call(path, { signal });
    if (!Array.isArray(data)) throw new ApiError('La respuesta del servidor no tiene el formato esperado.', 0);
    return data.filter(isRecord);
  }
}
