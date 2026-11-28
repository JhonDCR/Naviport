import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { documentTextOutline, downloadOutline, gridOutline, refreshOutline } from 'ionicons/icons';
import { environment } from '../../../../environments/environment';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebChartComponent } from '../../shared/charts/web-chart.component';
import { GerenteReportesExportService } from './gerente-reportes-export.service';
import { isCsvReport, isRecord, isReportData, isReportPeriod } from './gerente-reportes.models';
import type { ReportData, ReportPeriod } from './gerente-reportes.models';

const requestTimeoutMs = 10_000;
const objectUrlReleaseDelayMs = 1_000;
const periods = [
  { value: 'mes', label: 'Último mes' },
  { value: 'trimestre', label: 'Último trimestre' },
  { value: 'anio', label: 'Último año' },
] as const;
const metrics = [
  { key: 'ingresosUSD', label: 'Ingresos', unit: 'USD' },
  { key: 'costoOperativoUSD', label: 'Costos operativos', unit: 'USD' },
] as const;

@Component({
  selector: 'app-gerente-reportes',
  templateUrl: './gerente-reportes.page.html',
  styleUrl: './gerente-reportes.page.scss',
  imports: [DatePipe, IonIcon, WebChartComponent],
})
export class GerenteReportesPage {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly reportExport = inject(GerenteReportesExportService);
  private readonly refreshRequest = signal(0);

  readonly periods = periods;
  readonly metrics = metrics;
  readonly icons = { documentTextOutline, downloadOutline, gridOutline, refreshOutline };
  readonly period = signal<ReportPeriod>('mes');
  readonly metric = signal<(typeof metrics)[number]>(metrics[0]);
  readonly report = signal<ReportData | null>(null);
  readonly loading = signal(true);
  readonly exporting = signal<'csv' | 'pdf' | 'excel' | null>(null);
  readonly error = signal('');
  readonly exportError = signal('');
  readonly updatedAt = signal<Date | null>(null);
  readonly chart = computed(() => {
    const report = this.report();
    const key = this.metric().key;
    return (report?.evolucionIngresos ?? []).map((row) => ({
      label: `${row.mes} ${row.anio}`,
      value: row[key],
    }));
  });
  readonly totalViajes = computed(() => (this.report()?.cargaPorRuta ?? [])
    .reduce((total, route) => total + route.viajes, 0));
  readonly punctualitySummary = computed(() => {
    const report = this.report();
    if (!report) return '';
    const total = this.totalViajes();
    return total
      ? `Puntualidad: ${this.formatPercent(report.puntualidad)} · ${this.formatNumber(total)} analizados`
      : 'Sin viajes para calcular puntualidad';
  });
  readonly periodLabel = computed(() => periods.find(({ value }) => value === this.period())?.label ?? '');
  readonly trendRange = computed(() => {
    const data = this.report()?.evolucionIngresos ?? [];
    const first = data[0];
    const last = data.at(-1);
    return first && last
      ? `${first.mes} ${first.anio} – ${last.mes} ${last.anio}`
      : 'Sin evolución mensual disponible';
  });

  private readonly numberFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
  private readonly currencyFormat = new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  });

  constructor() {
    effect((onCleanup) => {
      const account = this.session.session();
      const period = this.period();
      this.refreshRequest();
      this.report.set(null);
      this.error.set('');
      this.exportError.set('');
      this.updatedAt.set(null);

      if (!account) {
        this.loading.set(false);
        this.error.set('Inicia sesión para consultar los reportes.');
        return;
      }

      const request = new AbortController();
      this.loading.set(true);
      void this.loadReport(account.accessToken, period, request.signal);
      onCleanup(() => request.abort());
    });
  }

  setPeriod(value: string): void {
    if (isReportPeriod(value)) this.period.set(value);
  }

  setMetric(value: string): void {
    const metric = metrics.find((option) => option.key === value);
    if (metric) this.metric.set(metric);
  }

  reload(): void {
    this.refreshRequest.update((revision) => revision + 1);
  }

  formatNumber(value: number): string {
    return this.numberFormat.format(value);
  }

  formatCurrency(value: number): string {
    return this.currencyFormat.format(value);
  }

  formatPercent(value: number): string {
    return `${this.formatNumber(value)} %`;
  }

  async downloadCsv(): Promise<void> {
    if (this.exporting()) return;
    const account = this.session.session();
    if (!account) {
      this.exportError.set('Inicia sesión para descargar el reporte.');
      return;
    }

    this.exporting.set('csv');
    this.exportError.set('');
    try {
      const query = new URLSearchParams({ periodo: this.period() });
      const response = await fetch(
        `${environment.webApiBaseUrl}/kpis/reportes/exportar-csv?${query}`,
        {
          headers: { Authorization: `Bearer ${account.accessToken}` },
          signal: AbortSignal.timeout(requestTimeoutMs),
        },
      );
      if (response.status === 401) {
        this.expireSession(account.accessToken);
        return;
      }
      if (!response.ok) throw new Error('CSV request failed');

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isCsvReport(payload['data'])) {
        throw new Error('Invalid CSV response');
      }
      const csv = payload['data'];
      const blob = new Blob(['\uFEFF', csv.csvContent], { type: csv.mimeType });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = csv.filename.split(/[\\/]/u).at(-1) || `naviport-reporte-${this.period()}.csv`;
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), objectUrlReleaseDelayMs);
    } catch {
      this.exportError.set('No pudimos generar el CSV. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(null);
    }
  }

  async downloadPdf(): Promise<void> {
    await this.exportFile('pdf');
  }

  async downloadExcel(): Promise<void> {
    await this.exportFile('excel');
  }

  private async exportFile(format: 'pdf' | 'excel'): Promise<void> {
    const report = this.report();
    if (!report || this.exporting()) return;

    this.exporting.set(format);
    this.exportError.set('');
    try {
      if (format === 'pdf') {
        await this.reportExport.exportPdf(report, this.periodLabel(), this.totalViajes());
      } else {
        await this.reportExport.exportExcel(report, this.periodLabel(), this.totalViajes());
      }
    } catch {
      this.exportError.set(`No pudimos generar el archivo ${format.toUpperCase()}. Inténtalo de nuevo.`);
    } finally {
      this.exporting.set(null);
    }
  }

  private async loadReport(token: string, period: ReportPeriod, signal: AbortSignal): Promise<void> {
    try {
      const query = new URLSearchParams({ periodo: period });
      const response = await fetch(`${environment.webApiBaseUrl}/kpis/reportes?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)]),
      });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.expireSession(token);
        return;
      }
      if (!response.ok) throw new Error('Report request failed');

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isReportData(payload['data']) || payload['data'].periodo !== period) {
        throw new Error('Invalid report response');
      }
      if (signal.aborted) return;
      this.report.set(payload['data']);
      this.updatedAt.set(new Date());
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar los reportes. Inténtalo de nuevo.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private expireSession(token: string): void {
    if (this.session.expire(token)) {
      void this.router.navigateByUrl('/login', { replaceUrl: true });
    }
  }
}
