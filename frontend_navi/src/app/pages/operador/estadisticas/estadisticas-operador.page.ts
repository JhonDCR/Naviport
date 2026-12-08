import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonBadge, IonCard, IonCardContent, IonIcon, IonProgressBar } from '@ionic/angular';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';

interface ScanStatistic {
  id: string;
  code: string;
  vessel: string;
  timestamp: string;
  time: string;
  result: 'OK' | 'Sello' | 'Avería';
  detail: string;
  confidence: number;
  image: string | null;
}

@Component({
  selector: 'app-estadisticas-operador',
  templateUrl: './estadisticas-operador.page.html',
  styleUrls: ['./estadisticas-operador.page.scss'],
  imports: [IonCard, IonCardContent, IonBadge, IonIcon, IonProgressBar],
})
export class EstadisticasOperadorPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly selectedFilter = signal<'todos' | 'ok' | 'sello' | 'averia'>('todos');
  readonly period = signal<'Hoy' | 'Semana'>('Hoy');
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly scans = signal<ScanStatistic[]>([]);
  readonly todaySummary = signal({
    total: 0,
    successful: 0,
    seals: 0,
    damage: 0,
  });

  readonly periodScans = computed(() => {
    const now = new Date();
    const start = new Date(now);
    if (this.period() === 'Hoy') start.setHours(0, 0, 0, 0);
    else start.setDate(start.getDate() - 7);
    return this.scans().filter((scan) => {
      const timestamp = new Date(scan.timestamp);
      return !Number.isNaN(timestamp.getTime()) && timestamp >= start;
    });
  });

  readonly stats = computed(() => {
    const counts = this.period() === 'Hoy'
      ? this.todaySummary()
      : {
          total: this.periodScans().length,
          successful: this.periodScans().filter((scan) => scan.result === 'OK').length,
          seals: this.periodScans().filter((scan) => scan.result === 'Sello').length,
          damage: this.periodScans().filter((scan) => scan.result === 'Avería').length,
        };
    return [
      { label: 'Totales', value: counts.total, icon: 'qr-code-outline', tone: 'blue' },
      { label: 'Exitosos', value: counts.successful, icon: 'checkmark-circle-outline', tone: 'green' },
      { label: 'Con novedad', value: counts.seals + counts.damage, icon: 'warning-outline', tone: 'amber' },
    ];
  });

  readonly filteredScans = computed(() => {
    const filter = this.selectedFilter();
    return this.periodScans().filter((scan) => {
      if (filter === 'todos') return true;
      if (filter === 'ok') return scan.result === 'OK';
      if (filter === 'sello') return scan.result === 'Sello';
      return scan.result === 'Avería';
    });
  });

  readonly goal = computed(() => {
    const total = this.stats()[0].value;
    const target = this.period() === 'Hoy' ? 45 : 240;
    const percentage = Math.min(100, Math.round((total / target) * 100));
    return { total, target, percentage };
  });

  constructor() {
    void this.loadStatistics();
  }

  async loadStatistics(): Promise<void> {
    this.loading.set(true);
    try {
      const [summary, history] = await Promise.all([
        this.api.get<{
          escaneosHoy?: number;
          exitososHoy?: number;
          sellosHoy?: number;
          averiasHoy?: number;
        }>('/escaner/resumen-operador'),
        this.api.get<Array<{
          id: string;
          codigoLeido?: string;
          buqueNombre?: string;
          observaciones?: string | null;
          confianza?: number;
          estadoSello?: string;
          estadoVerificacion?: string;
          fecha: string | Date;
          rutaArchivo?: string;
          tiempoRelativo?: string;
        }>>('/escaner/historial?soloMios=true&limit=100'),
      ]);
      const scans = history.map((scan) => {
        const status = `${scan.estadoSello ?? scan.estadoVerificacion ?? ''}`.toLowerCase();
        return {
          id: scan.id,
          code: scan.codigoLeido?.startsWith('#') ? scan.codigoLeido : `#${scan.codigoLeido ?? 'N/D'}`,
          vessel: scan.buqueNombre ?? 'Buque asignado',
          timestamp: String(scan.fecha),
          time: scan.tiempoRelativo ?? new Date(scan.fecha).toLocaleString('es-EC'),
          result: status.includes('aver') ? 'Avería' as const : status.includes('sello') ? 'Sello' as const : 'OK' as const,
          detail: scan.observaciones || 'Verificación manual registrada',
          confidence: scan.confianza ?? 0,
          image: this.api.getMediaUrl(scan.rutaArchivo),
        };
      });
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const todayScans = scans.filter((scan) => {
        const timestamp = new Date(scan.timestamp);
        return !Number.isNaN(timestamp.getTime()) && timestamp >= startOfToday;
      });
      const countOrFallback = (count: number | undefined, fallback: number): number =>
        typeof count === 'number' && Number.isFinite(count) ? count : fallback;
      this.todaySummary.set({
        total: countOrFallback(summary.escaneosHoy, todayScans.length),
        successful: countOrFallback(
          summary.exitososHoy,
          todayScans.filter((scan) => scan.result === 'OK').length,
        ),
        seals: countOrFallback(
          summary.sellosHoy,
          todayScans.filter((scan) => scan.result === 'Sello').length,
        ),
        damage: countOrFallback(
          summary.averiasHoy,
          todayScans.filter((scan) => scan.result === 'Avería').length,
        ),
      });
      this.scans.set(scans);
      this.errorMessage.set(null);
    } catch (error) {
      this.errorMessage.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión caducó. Inicia sesión para ver las estadísticas.'
          : error instanceof Error
            ? `No se pudieron cargar las estadísticas: ${error.message}`
            : 'No se pudieron cargar las estadísticas.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  setFilter(filter: 'todos' | 'ok' | 'sello' | 'averia'): void {
    this.selectedFilter.set(filter);
  }

  setPeriod(period: 'Hoy' | 'Semana'): void {
    this.period.set(period);
  }

  onScanPhotoError(scanId: string): void {
    this.scans.update((items) =>
      items.map((item) => item.id === scanId ? { ...item, image: null } : item),
    );
  }

  goBack(): void {
    void this.router.navigateByUrl('/operador/inicio');
  }
}
