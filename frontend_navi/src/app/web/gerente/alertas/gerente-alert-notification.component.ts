import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { WebSessionService } from '../../acceso/web-session.service';

const requestTimeoutMs = 10_000;
const notificationPollIntervalMs = 30_000;
const notificationToneHz = 740;
const notificationMinimumGain = 0.0001;
const notificationPeakGain = 0.07;
const notificationAttackSeconds = 0.02;
const notificationDurationSeconds = 0.2;
const oscillatorStopDelaySeconds = 0.21;
export const INCIDENT_SUMMARY_ROUTE = '/gerente/resumen-operativo';

interface ManagerIncident {
  referencia: string;
  buque: string;
  ruta: string;
  gravedad?: string;
  fecha: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isManagerIncident(value: unknown): value is ManagerIncident & { tipoRegistro: 'alerta_incidente' } {
  return isRecord(value)
    && value['tipoRegistro'] === 'alerta_incidente'
    && typeof value['referencia'] === 'string'
    && typeof value['buque'] === 'string'
    && typeof value['ruta'] === 'string'
    && typeof value['fecha'] === 'string'
    && (value['gravedad'] === undefined || typeof value['gravedad'] === 'string');
}

function incidentsFromPayload(payload: unknown): ManagerIncident[] {
  if (!isRecord(payload) || !isRecord(payload['data'])
    || !Array.isArray(payload['data']['enviosYAlertasRecientes'])) {
    throw new Error('Invalid manager summary response');
  }

  return payload['data']['enviosYAlertasRecientes']
    .filter(isManagerIncident)
    .map(({ referencia, buque, ruta, gravedad, fecha }) => ({ referencia, buque, ruta, gravedad, fecha }));
}

function incidentKey(incident: ManagerIncident): string {
  return JSON.stringify([incident.referencia, incident.fecha, incident.buque]);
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
    if (!account) return;

    const controller = new AbortController();
    const knownIncidents = new Set<string>();
    let hasInitialResponse = false;
    let requestInFlight = false;

    const poll = async (): Promise<void> => {
      if (requestInFlight || controller.signal.aborted) return;
      requestInFlight = true;
      try {
        const response = await fetch(`${environment.webApiBaseUrl}/kpis/resumen`, {
          headers: { Authorization: `Bearer ${account.accessToken}` },
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(requestTimeoutMs),
          ]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          if (this.session.expire(account.accessToken)) {
            void this.router.navigateByUrl('/login', { replaceUrl: true });
          }
          return;
        }
        if (!response.ok) throw new Error('Manager summary request failed');

        const incidents = incidentsFromPayload(await response.json());
        if (controller.signal.aborted) return;
        this.pollError.set('');

        if (!hasInitialResponse) {
          hasInitialResponse = true;
          incidents.forEach((incident) => knownIncidents.add(incidentKey(incident)));
          if (incidents.length && !this.isIncidentPage()) {
            this.alert.set(incidents[0]);
            this.isNew.set(false);
            this.visible.set(true);
          }
          return;
        }

        const newIncidents = incidents.filter((incident) => !knownIncidents.has(incidentKey(incident)));
        incidents.forEach((incident) => knownIncidents.add(incidentKey(incident)));
        if (newIncidents.length && !this.isIncidentPage()) {
          this.alert.set(newIncidents[0]);
          this.isNew.set(true);
          this.expanded.set(false);
          this.visible.set(true);
          void this.playNotificationSound();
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
    return path === INCIDENT_SUMMARY_ROUTE;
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
