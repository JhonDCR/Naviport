import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';

const notificationPollIntervalMs = 30_000;
const notificationToneHz = 740;
const notificationMinimumGain = 0.0001;
const notificationPeakGain = 0.07;
const notificationAttackSeconds = 0.02;
const notificationDurationSeconds = 0.2;
const oscillatorStopDelaySeconds = 0.21;
const alertPage = '/gerente/alertas';
export const INCIDENT_SUMMARY_ROUTE = '/gerente/resumen-operativo';

interface ManagerIncident {
  referencia: string;
  ruta: string;
  fecha: string;
}

function lastOpened(events: unknown[]): ManagerIncident | null {
  const opened = events.filter(event => isRecord(event) && event['state'] === 'nueva'
    && typeof event['reference'] === 'string' && typeof event['at'] === 'string').at(-1);
  if (!isRecord(opened)) return null;
  const [type, ...reference] = String(opened['reference']).split(':');
  return { referencia: reference.join(':') || type, ruta: type.replaceAll('_', ' '), fecha: String(opened['at']) };
}

@Component({
  selector: 'app-gerente-alert-notification',
  templateUrl: './gerente-alert-notification.component.html',
  styleUrl: './gerente-alert-notification.component.scss',
  imports: [DatePipe, RouterLink],
})
export class GerenteAlertNotificationComponent {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private audioContext: AudioContext | null = null;
  private refresh?: () => Promise<void>;

  readonly alert = signal<ManagerIncident | null>(null);
  readonly expanded = signal(false);
  readonly visible = signal(false);
  readonly isNew = signal(false);
  readonly soundEnabled = signal(true);
  readonly soundError = signal('');
  readonly pollError = signal('');

  constructor() {
    const account = this.session.session();
    if (account?.usuario.rol !== 'gerente') return;

    const controller = new AbortController();
    const key = 'naviport.alert-cursor:' + (account.usuario.id ?? account.usuario.correo);
    let cursor: string | undefined;
    try { cursor = sessionStorage.getItem(key) ?? undefined; } catch { /* Storage may be unavailable. */ }
    let requestInFlight = false;

    const poll = async (): Promise<void> => {
      if (requestInFlight || controller.signal.aborted) return;
      requestInFlight = true;
      try {
        const hadCursor = cursor !== undefined;
        let next = cursor;
        let newest: ManagerIncident | null = null;
        while (!controller.signal.aborted) {
          const endpoint = next === undefined ? 'alertas-web/eventos' : 'alertas-web/eventos?desde=' + encodeURIComponent(next);
          const response = await webRequest(endpoint, { token: account.accessToken, signal: controller.signal });
          if (controller.signal.aborted) return;
          if (response.status === 401) {
            if (this.session.expire(account.accessToken)) {
              void this.router.navigate(['/servicios'], {
                queryParams: { acceso: 'login', destino: this.router.url },
                replaceUrl: true,
              });
            }
            return;
          }
          if (!response.ok) throw new Error('Alert request failed');
          const data = await readWebData(response);
          if (!isRecord(data) || !Array.isArray(data['events']) || typeof data['cursor'] !== 'string') {
            throw new Error('Invalid alert response');
          }
          const events = data['events'];
          newest = lastOpened(events) ?? newest;
          const previous = next;
          next = data['cursor'];
          if (events.length < 100 || previous === next) break;
        }
        if (controller.signal.aborted) return;
        cursor = next;
        if (cursor) {
          try { sessionStorage.setItem(key, cursor); } catch { /* The in-memory cursor still advances. */ }
        }
        this.pollError.set('');
        if (newest && !this.isIncidentPage()) {
          this.alert.set(newest);
          this.isNew.set(hadCursor);
          this.expanded.set(false);
          this.visible.set(true);
          if (hadCursor) void this.playNotificationSound();
        }
      } catch {
        if (!controller.signal.aborted) this.pollError.set('No se pudieron consultar nuevas alertas.');
      } finally {
        requestInFlight = false;
      }
    };

    this.refresh = poll;
    void poll();
    const timer = window.setInterval(() => {
      if (!document.hidden) void poll();
    }, notificationPollIntervalMs);
    this.destroyRef.onDestroy(() => {
      controller.abort();
      window.clearInterval(timer);
      this.refresh = undefined;
      if (this.audioContext && this.audioContext.state !== 'closed') {
        void this.audioContext.close();
      }
    });
  }

  refreshAlerts(): Promise<void> {
    return this.refresh?.() ?? Promise.resolve();
  }

  toggleDetails(): void {
    this.expanded.update((expanded) => !expanded);
  }

  dismiss(): void {
    this.visible.set(false);
  }

  async toggleSound(): Promise<void> {
    if (this.soundEnabled()) {
      this.soundEnabled.set(false);
      this.soundError.set('');
      return;
    }

    this.soundEnabled.set(true);
    await this.playNotificationSound();
  }

  private isIncidentPage(): boolean {
    const path = this.router.url.split(/[?#]/u, 1)[0];
    return path === alertPage;
  }

  private async playNotificationSound(): Promise<void> {
    if (!this.soundEnabled()) return;

    try {
      if (typeof AudioContext === 'undefined') throw new Error('Web Audio is unavailable');
      this.audioContext ??= new AudioContext();
      if (this.audioContext.state === 'suspended') await this.audioContext.resume();

      const oscillator = this.audioContext.createOscillator();
      const volume = this.audioContext.createGain();
      const startsAt = this.audioContext.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(notificationToneHz, startsAt);
      volume.gain.setValueAtTime(notificationMinimumGain, startsAt);
      volume.gain.exponentialRampToValueAtTime(notificationPeakGain, startsAt + notificationAttackSeconds);
      volume.gain.exponentialRampToValueAtTime(notificationMinimumGain, startsAt + notificationDurationSeconds);
      oscillator.connect(volume);
      volume.connect(this.audioContext.destination);
      oscillator.start(startsAt);
      oscillator.stop(startsAt + oscillatorStopDelaySeconds);
      this.soundError.set('');
    } catch {
      this.soundEnabled.set(false);
      this.soundError.set('El navegador bloqueó el sonido. Pulsa “Activar sonido” para habilitarlo.');
    }
  }
}
