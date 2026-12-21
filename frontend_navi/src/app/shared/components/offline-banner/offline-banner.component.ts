import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { ConexionService } from '../../../core/conexion.service';

/** Aviso fijo arriba mientras el dispositivo no tiene conexión. */
@Component({
  selector: 'app-offline-banner',
  imports: [IonIcon],
  template: `
    @if (!conexion.online()) {
      <div class="offline-banner" role="status" aria-live="polite">
        <ion-icon name="cloud-offline-outline" aria-hidden="true"></ion-icon>
        <span><strong>Sin conexión.</strong> {{ mensaje }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: calc(env(safe-area-inset-top, 0px) + 8px) 12px auto;
      z-index: 30;
      pointer-events: none;
    }

    .offline-banner {
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: 420px;
      margin: 0 auto;
      padding: 9px 14px;
      border-radius: 14px;
      background: #1f2937;
      box-shadow: 0 6px 18px rgb(17 24 39 / 22%);
      color: #f9fafb;
      font-size: 12.5px;
      line-height: 1.4;
      animation: entrar 200ms ease-out both;
    }

    ion-icon { flex: 0 0 auto; color: #fbbf24; font-size: 17px; }

    @keyframes entrar {
      from { opacity: 0; transform: translateY(-6px); }
    }

    @media (prefers-reduced-motion: reduce) {
      .offline-banner { animation: none; }
    }
  `,
})
export class OfflineBannerComponent {
  readonly conexion = inject(ConexionService);
  mensaje = 'Ves los últimos datos cargados; los cambios se envían al volver la red.';
}
