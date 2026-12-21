import { Injectable, inject, linkedSignal } from '@angular/core';
import { WebSessionService } from '../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../shared/api/web-api';

/** Cantidad de avisos sin leer de la cuenta activa, para la campana de la cabecera. */
@Injectable({ providedIn: 'root' })
export class AvisosPendientes {
  private readonly session = inject(WebSessionService).session;
  readonly count = linkedSignal({ source: () => this.session()?.accessToken, computation: () => 0 });

  async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('cargas/notificaciones', { token, signal });
      const data = response.ok ? await readWebData(response) : null;
      if (Array.isArray(data) && this.session()?.accessToken === token) {
        this.count.set(data.filter(item => isRecord(item) && item['leida'] !== true).length);
      }
    } catch { /* La campana es un complemento: sin conexión queda sin marca. */ }
  }
}
