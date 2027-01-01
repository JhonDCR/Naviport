import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { checkmarkCircleOutline, chevronForward, refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { SessionApi } from '../../shared/api/session-api';
import { WebChartComponent } from '../../shared/charts/web-chart.component';
import { loadTrips } from '../../shared/paneles/board-api';
import type { Trip } from '../../shared/paneles/board-data';
import { BoardMapComponent } from '../../shared/paneles/board-map.component';
import { formatDate, formatLongDate, formatNumber, formatPercent, formatTime, plural } from '../../shared/ui/format';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { alertStates } from '../alertas/alerta';
import { AlertasStore } from '../alertas/alertas.store';
import { gerenteAlerts } from '../gerente-navigation';
import { activeTrips, arrivalRows, busiestRoutes, containersIn, occupancy, punctuality, tripsByState } from './operacion';

/** Parte de `kpis/resumen` que usa esta página. */
interface Summary {
  buquesActivos: number;
  totalBuques: number;
  incidentesPendientes: number;
  toneladasPorMes: { mes: string; anio: number; toneladas: number }[];
  enviosYAlertasRecientes: {
    tipoRegistro: 'viaje' | 'alerta_incidente';
    referencia: string;
    buque: string;
    ruta: string;
    gravedad?: string;
    fecha: string;
  }[];
}

interface Attention {
  id: string;
  tone: 'danger' | 'pending';
  title: string;
  detail: string;
  path: string;
  query?: Record<string, string>;
}

const refreshMs = 60_000;
const alertLimit = 3;
const arrivalLimit = 6;
const incidentLimit = 4;

/** `/gerente/inicio`: qué necesita atención y cómo va la operación. */
@Component({
  selector: 'app-gerente-inicio',
  templateUrl: './gerente-inicio.page.html',
  styleUrl: './gerente-inicio.page.scss',
  imports: [BoardMapComponent, IonIcon, RouterLink, WebChartComponent, WebSkeletonComponent],
})
export class GerenteInicioPage {
  private readonly session = inject(WebSessionService).session;
  private readonly api = inject(SessionApi);
  private readonly alerts = inject(AlertasStore);
  private readonly manualRefresh = signal(0);

  readonly icons = { checkmarkCircleOutline, chevronForward, refreshOutline };
  readonly number = formatNumber;
  readonly percent = formatPercent;
  readonly date = formatDate;
  readonly time = formatTime;
  readonly plural = plural;
  readonly today = formatLongDate(Date.now());
  readonly alertsPage = gerenteAlerts;
  readonly severityTones: Record<string, string> = { alta: 'danger', media: 'pending' };

  readonly summary = signal<Summary | null>(null);
  readonly trips = signal<readonly Trip[]>([]);
  /** Solicitudes de soporte sin responder; `null` si no se pudo consultar. */
  readonly openTickets = signal<number | null>(null);
  readonly refreshing = signal(false);
  readonly updatedAt = signal<Date | null>(null);
  readonly error = signal('');

  readonly active = computed(() => activeTrips(this.trips()));
  readonly containers = computed(() => containersIn(this.active()));
  readonly onTime = computed(() => punctuality(this.trips()));
  readonly load = computed(() => occupancy(this.active()));
  readonly routes = computed(() => busiestRoutes(this.active()));
  readonly states = computed(() => tripsByState(this.trips()));
  private readonly arrivals = computed(() => arrivalRows(this.active()));
  readonly visibleArrivals = computed(() => this.arrivals().slice(0, arrivalLimit));
  readonly hiddenArrivals = computed(() => Math.max(0, this.arrivals().length - arrivalLimit));
  private readonly openIncidents = computed(() =>
    (this.summary()?.enviosYAlertasRecientes ?? []).filter(event => event.tipoRegistro === 'alerta_incidente'));
  readonly incidents = computed(() => this.openIncidents().slice(0, incidentLimit));
  readonly months = computed(() =>
    (this.summary()?.toneladasPorMes ?? []).map(({ mes, anio, toneladas }) => ({ label: `${mes} ${anio}`, value: toneladas })));
  readonly alertCount = computed(() => this.alerts.open().length);

  /** Todo lo que espera una decisión, de lo más urgente a lo menos. */
  readonly attention = computed<readonly Attention[]>(() => {
    const open = this.alerts.open();
    const items: Attention[] = open.slice(0, alertLimit).map(alert => ({
      id: alert.reference, tone: alertStates[alert.state].tone === 'danger' ? 'danger' : 'pending',
      title: alert.title, detail: alert.detail, path: gerenteAlerts, query: { alerta: alert.reference },
    }));
    const alerted = new Set(open.map(alert => alert.reference));
    const overdue = this.arrivals().filter(trip => trip.overdue && !alerted.has('viaje_retrasado:' + trip.code));
    if (overdue.length) {
      items.push({
        id: 'overdue', tone: 'pending', path: '/gerente/flota', detail: overdue.map(trip => trip.vessel).join(', '),
        title: overdue.length === 1 ? '1 viaje superó su llegada prevista' : `${overdue.length} viajes superaron su llegada prevista`,
      });
    }
    const incidents = this.summary()?.incidentesPendientes ?? 0;
    if (incidents) {
      const severe = this.openIncidents().filter(incident => incident.gravedad === 'alta').length;
      items.push({
        id: 'incidents', tone: severe ? 'danger' : 'pending', path: '/gerente/incidentes',
        title: plural(incidents, 'incidente sin resolver', 'incidentes sin resolver'),
        detail: severe ? `${severe} de gravedad alta` : 'Revisa su estado',
      });
    }
    const tickets = this.openTickets();
    if (tickets) {
      items.push({
        id: 'tickets', tone: 'pending', path: '/gerente/soporte',
        title: plural(tickets, 'solicitud de soporte', 'solicitudes de soporte'), detail: 'Sin responder',
      });
    }
    return items;
  });

  constructor() {
    effect(onCleanup => {
      const token = this.session()?.accessToken;
      this.manualRefresh();
      if (!token) return;
      const request = new AbortController();
      const refresh = () => void untracked(() => this.refresh(token, request.signal));
      refresh();
      const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, refreshMs);
      onCleanup(() => {
        request.abort();
        window.clearInterval(timer);
      });
    });
  }

  reload(): void {
    this.manualRefresh.update(value => value + 1);
  }

  private async refresh(token: string, signal: AbortSignal): Promise<void> {
    this.refreshing.set(true);
    void this.alerts.load();
    const [summary, trips, tickets] = await Promise.allSettled([
      this.api.call('kpis/resumen', { signal }), loadTrips(token, signal), this.api.list('soporte', signal),
    ]);
    if (signal.aborted) return;
    this.refreshing.set(false);
    this.openTickets.set(tickets.status === 'fulfilled' ? tickets.value.filter(ticket => ticket['estado'] === 'abierto').length : null);
    if (summary.status === 'rejected' || trips.status === 'rejected') {
      this.error.set(this.summary() ? 'No pudimos actualizar. Se muestra la última consulta.' : 'No pudimos cargar el resumen de la operación.');
      return;
    }
    this.error.set('');
    this.summary.set(summary.value as Summary);
    this.trips.set(trips.value);
    this.updatedAt.set(new Date());
  }
}
