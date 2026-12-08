import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline, checkmarkCircleOutline, cubeOutline, speedometerOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { webRequest } from '../../shared/api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';
import { type ChartPoint, WebChartComponent } from '../../shared/charts/web-chart.component';
import type { Trip } from '../../shared/paneles/board-data';

const stages = [
  { key: 'en_ruta', label: 'En ruta' },
  { key: 'programado', label: 'Programados' },
  { key: 'finalizado', label: 'Finalizados' },
  { key: 'retrasado', label: 'Retrasados' },
] as const;

type TripStatus = (typeof stages)[number]['key'];

interface DashboardData {
  buquesActivos: number;
  totalBuques: number;
  incidentesPendientes: number;
  toneladasPorMes: { mes: string; anio: number; toneladas: number }[];
  distribucionEstadoViajes: Record<TripStatus, number>;
  enviosYAlertasRecientes: {
    tipoRegistro: 'viaje' | 'alerta_incidente';
    referencia: string;
    buque: string;
    ruta: string;
    gravedad?: string;
    fecha: string;
  }[];
}

@Component({
  selector: 'app-gerente-resumen',
  templateUrl: './gerente-resumen.page.html',
  styleUrl: './gerente-resumen.page.scss',
  imports: [WebSkeletonComponent, DatePipe, IonIcon, RouterLink, WebChartComponent],
})
export class GerenteResumenPage {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private refreshData?: () => void;
  readonly refreshing = signal(false);
  readonly updatedAt = signal<Date | null>(null);
  readonly account = this.session.session;
  readonly summary = signal<DashboardData | null>(null);
  readonly trips = signal<Trip[]>([]);
  readonly error = signal('');
  readonly icons = { boatOutline, checkmarkCircleOutline, cubeOutline, speedometerOutline };
  readonly formatNumber = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format;
  private readonly formatCoordinate = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format;

  readonly trendPoints = computed(() => (this.summary()?.toneladasPorMes ?? [])
    .map(({ mes, anio, toneladas }) => ({ label: `${mes} ${anio}`, value: toneladas })));
  readonly trendPeriod = computed(() => {
    const months = this.summary()?.toneladasPorMes ?? [];
    const first = months[0];
    const last = months.at(-1);
    return first && last ? `${first.mes} ${first.anio} – ${last.mes} ${last.anio} · t` : 'Toneladas';
  });
  readonly stages = computed(() => stages.map(({ key, label }) => ({
    key, label, count: this.summary()?.distribucionEstadoViajes[key] ?? 0,
  })));
  readonly stagePoints = computed<ChartPoint[]>(() => this.stages()
    .map(({ label, count }) => ({ label, value: count })));
  readonly tripTotal = computed(() => this.stages().reduce((total, stage) => total + stage.count, 0));
  readonly active = computed(() => this.trips()
    .filter(({ estado, fechas }) => (estado === 'en_ruta' || estado === 'retrasado') && !fechas?.llegadaReal));
  readonly inTransit = computed(() => this.active().reduce((sum, trip) => sum + (trip.resumenCarga?.contenedores ?? 0), 0));
  readonly occupancy = computed(() => {
    const rates = this.active().flatMap(({ buqueId, resumenCarga }) => {
      const capacity = buqueId?.capacidadToneladas;
      const tonnes = resumenCarga?.toneladas;
      return typeof capacity === 'number' && capacity > 0 && typeof tonnes === 'number' && tonnes >= 0
        ? [100 * tonnes / capacity] : [];
    });
    return { count: rates.length, rate: rates.length ? rates.reduce((total, value) => total + value, 0) / rates.length : null };
  });
  readonly onTime = computed(() => {
    const now = Date.now();
    const deliveries = this.trips().flatMap(({ estado, fechas }) => {
      if (estado === 'programado') return [];
      if (estado === 'retrasado') return [false];
      const actual = Date.parse(fechas?.llegadaReal ?? '');
      const estimate = Date.parse(fechas?.llegadaEstimada ?? '');
      if (estado === 'finalizado') {
        return [Number.isFinite(actual) && Number.isFinite(estimate) ? actual <= estimate : true];
      }
      return [!(Number.isFinite(estimate) && estimate < now)];
    });
    const count = deliveries.filter((punctual) => punctual).length;
    return { count, total: deliveries.length, rate: deliveries.length ? 100 * count / deliveries.length : null };
  });
  readonly routes = computed(() => {
    const counts = new Map<string, number>();
    for (const trip of this.active()) {
      const origin = trip.origenId?.ciudad;
      const destination = trip.destinoId?.ciudad;
      if (!origin || !destination) continue;
      const route = `${origin} → ${destination}`;
      counts.set(route, (counts.get(route) ?? 0) + (trip.resumenCarga?.contenedores ?? 0));
    }
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return top.map(([route, count]) => ({ route, count }));
  });
  readonly routePoints = computed(() => this.routes()
    .map(({ route, count }) => ({ label: route, value: count })));
  readonly riskOnly = signal(false);
  readonly arrivals = computed(() => {
    const now = Date.now();
    return this.active().flatMap((trip) => {
      const eta = Date.parse(trip.fechas?.llegadaEstimada ?? '');
      if (!Number.isFinite(eta)) return [];
      const [lon, lat] = trip.ultimaPosicion?.coordinates ?? [NaN, NaN];
      const position = Math.abs(lon) <= 180 && Math.abs(lat) <= 90
        ? `${this.formatCoordinate(Math.abs(lat))}° ${lat < 0 ? 'S' : 'N'} · ${this.formatCoordinate(Math.abs(lon))}° ${lon < 0 ? 'O' : 'E'}`
        : null;
      const overdue = eta < now;
      return [{ ...trip, eta, overdue, atRisk: overdue || trip.estado === 'retrasado', position }];
    }).sort((a, b) => Number(a.overdue) - Number(b.overdue) || (a.overdue ? b.eta - a.eta : a.eta - b.eta));
  });
  readonly riskCount = computed(() => this.arrivals().filter((trip) => trip.atRisk).length);
  readonly visibleArrivals = computed(() => this.arrivals().filter((trip) => !this.riskOnly() || trip.atRisk).slice(0, 5));
  readonly incidents = computed(() => (this.summary()?.enviosYAlertasRecientes ?? [])
    .filter((event) => event.tipoRegistro === 'alerta_incidente'));

  constructor() {
    effect((onCleanup) => {
      const account = this.account();
      this.summary.set(null);
      this.trips.set([]);
      this.error.set('');
      this.updatedAt.set(null);
      if (!account) return;

      const request = new AbortController();
      let started = false;
      const refresh = async () => {
        if (started) return;
        started = true;
        this.refreshing.set(true);
        try {
          await this.load(account.accessToken, request.signal);
        } finally {
          started = false;
          if (!request.signal.aborted) this.refreshing.set(false);
        }
      };
      this.refreshData = refresh;
      void refresh();
      const timer = window.setInterval(() => {
        if (!document.hidden) void refresh();
      }, 60_000);
      onCleanup(() => {
        request.abort();
        window.clearInterval(timer);
        this.refreshData = undefined;
      });
    });
  }

  reload(): void {
    this.refreshData?.();
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const options = { token, signal };
      const [summary, voyages] = await Promise.all([
        webRequest('kpis/resumen', options),
        webRequest('viajes', options),
      ]);
      if (signal.aborted) return;
      if (summary.status === 401 || voyages.status === 401) {
        if (this.session.expire(token)) {
          void this.router.navigate(['/servicios'], {
            queryParams: { acceso: 'login', destino: this.router.url },
            replaceUrl: true,
          });
        }
        return;
      }
      if (!summary.ok || !voyages.ok) throw new Error();
      const [metrics, trips] = await Promise.all([
        summary.json() as Promise<{ data: DashboardData }>,
        voyages.json() as Promise<{ data: Trip[] }>,
      ]);
      if (signal.aborted) return;
      this.trips.set(trips.data);
      this.summary.set(metrics.data);
      this.updatedAt.set(new Date());
      this.error.set('');
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar el resumen operativo.');
    }
  }
}
