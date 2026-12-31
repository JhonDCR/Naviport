import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { NaviportApiError, NaviportTimeoutError } from './naviport-api.service';

/** Fallo de red (sin conexión, servidor inalcanzable o sin respuesta a tiempo), a diferencia de una respuesta de error del servidor. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof NaviportApiError) return false;
  return error instanceof TypeError || error instanceof NaviportTimeoutError || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

/** Estado de la conexión del dispositivo, como señal. Lo usan los shells móviles y la cola de inspecciones. */
@Injectable({ providedIn: 'root' })
export class ConexionService {
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine !== false);

  constructor() {
    if (typeof window === 'undefined') return;
    const update = () => this.online.set(navigator.onLine !== false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    });
  }
}
