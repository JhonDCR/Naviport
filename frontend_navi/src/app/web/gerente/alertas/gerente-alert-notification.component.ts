import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { closeOutline, notificationsOutline, volumeHighOutline, volumeMuteOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { SessionApi } from '../../shared/api/session-api';
import { isRecord } from '../../shared/api/web-api';
import { gerenteAlerts } from '../gerente-navigation';
import { AlertSound } from './alert-sound';
import { AlertasStore } from './alertas.store';

const pollMs = 30_000;
/** Eventos por consulta; una página llena indica que puede haber más. */
const eventPage = 100;

/** Vigila las alertas mientras el panel está abierto: mantiene el contador al día y avisa de las nuevas. */
@Component({
  selector: 'app-gerente-alert-notification',
  imports: [IonIcon, RouterLink],
  template: `
    @if (alert(); as item) {
      <aside role="status">
        <ion-icon class="bell" [icon]="icons.notificationsOutline" aria-hidden="true" />
        <div class="text">
          <strong>{{ item.title }}</strong>
          <p>{{ item.detail }}</p>
          <a class="g-link" [routerLink]="page" [queryParams]="{ alerta: item.reference }" (click)="dismiss()">Ver la alerta</a>
        </div>
        <button type="button" [attr.aria-pressed]="!sound()" [attr.aria-label]="sound() ? 'Silenciar avisos' : 'Activar sonido de avisos'"
          [title]="sound() ? 'Silenciar' : 'Activar sonido'" (click)="toggleSound()">
          <ion-icon [icon]="sound() ? icons.volumeHighOutline : icons.volumeMuteOutline" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Cerrar aviso" title="Cerrar" (click)="dismiss()"><ion-icon [icon]="icons.closeOutline" aria-hidden="true" /></button>
      </aside>
    }
  `,
  styles: `
    aside {
      position: fixed; z-index: 20; inset: auto 24px 24px auto; display: flex; align-items: flex-start; gap: 4px; width: min(380px, calc(100vw - 32px));
      padding: 14px 10px 14px 16px; border: 1px solid var(--g-line); border-radius: var(--web-card-radius); background: var(--g-white); color: var(--g-ink); box-shadow: var(--web-overlay-shadow);
    }
    .bell { flex: none; margin-inline-end: 10px; padding: 8px; border-radius: 50%; background: var(--web-status-danger-bg); color: var(--web-status-danger); font-size: 1.15rem; }
    .text { flex: 1; min-width: 0; }
    strong { font-size: .92rem; font-weight: 600; }
    p { margin: 2px 0 6px; color: var(--g-muted); font-size: .84rem; line-height: 1.45; overflow-wrap: anywhere; }
    button { display: grid; flex: none; place-items: center; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--g-muted); font-size: 1.15rem; cursor: pointer; transition: background-color 140ms, color 140ms; }
    button:hover { background: color-mix(in srgb, currentColor 14%, transparent); color: var(--g-ink); }
    @media (max-width: 560px) { aside { inset: auto 16px 16px; } }
    @media (prefers-reduced-motion: no-preference) {
      aside { animation: notice-in 180ms ease-out; }
      @keyframes notice-in { from { opacity: 0; transform: translateY(8px); } }
    }
  `,
})
export class GerenteAlertNotificationComponent {
  private readonly session = inject(WebSessionService).session;
  private readonly api = inject(SessionApi);
  private readonly store = inject(AlertasStore);
  private readonly router = inject(Router);
  private readonly player = new AlertSound();
  private readonly lifetime = new AbortController();
  private readonly cursorKey: string;
  private cursor: string | null = null;
  private polling = false;
  private readonly latest = signal('');

  readonly page = gerenteAlerts;
  readonly icons = { closeOutline, notificationsOutline, volumeHighOutline, volumeMuteOutline };
  readonly sound = signal(this.player.enabled());
  /** Última alerta recibida, mientras siga pendiente. En la página de Alertas no hace falta. */
  readonly alert = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    return url.startsWith(gerenteAlerts) ? undefined : this.store.open().find(alert => alert.reference === this.latest());
  });

  constructor() {
    const account = this.session()?.usuario;
    this.cursorKey = 'naviport.alert-cursor:' + (account?.id ?? account?.correo);
    if (account?.rol !== 'gerente') return;
    try { this.cursor = sessionStorage.getItem(this.cursorKey); } catch { /* Sin almacenamiento: empieza desde ahora. */ }
    void this.store.load();
    void this.refresh();
    const timer = window.setInterval(() => { if (!document.hidden) void this.refresh(); }, pollMs);
    inject(DestroyRef).onDestroy(() => {
      this.lifetime.abort();
      window.clearInterval(timer);
      this.player.dispose();
    });
  }

  /** Consulta los eventos desde el último visto. La primera vez solo toma el punto de partida. */
  async refresh(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      const firstTime = this.cursor === null;
      let opened = '';
      let changed = false;
      for (;;) {
        const since: string | null = this.cursor;
        const data = await this.api.call('alertas-web/eventos' + (since === null ? '' : '?desde=' + encodeURIComponent(since)), { signal: this.lifetime.signal });
        if (this.lifetime.signal.aborted) return;
        if (!isRecord(data) || !Array.isArray(data['events']) || typeof data['cursor'] !== 'string') return;
        const events = data['events'].filter(isRecord);
        changed ||= events.length > 0;
        for (const event of events) if (event['state'] === 'nueva' && typeof event['reference'] === 'string') opened = event['reference'];
        this.cursor = data['cursor'];
        if (events.length < eventPage || this.cursor === since) break;
      }
      try { sessionStorage.setItem(this.cursorKey, this.cursor); } catch { /* El cursor sigue en memoria. */ }
      if (firstTime || !changed) return;
      await this.store.load();
      if (!opened || this.lifetime.signal.aborted) return;
      this.latest.set(opened);
      if (this.sound()) void this.player.play();
    } catch { /* Sin conexión: se reintenta en la siguiente vuelta. */ } finally {
      this.polling = false;
    }
  }

  dismiss(): void {
    this.latest.set('');
  }

  toggleSound(): void {
    const enabled = !this.sound();
    this.sound.set(enabled);
    this.player.remember(enabled);
    if (enabled) void this.player.play();
  }
}
