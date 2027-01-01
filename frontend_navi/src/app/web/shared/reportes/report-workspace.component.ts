import { DatePipe } from '@angular/common';
import { WebAyudaComponent } from '../ui/web-ayuda.component';
import { Component, computed, DestroyRef, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { documentTextOutline, downloadOutline, gridOutline, linkOutline, refreshOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { readWebData, webRequest } from '../api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebChartComponent } from '../charts/web-chart.component';
import { fileDay, formatMoney, formatNumber, formatPercent, plural } from '../ui/format';
import { ConteoDirective } from '../ui/conteo.directive';
import { MenuComponent } from '../ui/menu.component';
import { csvFile } from '../documentos/csv';
import { copyText } from '../ui/copy-text';
import { downloadFile } from '../ui/download-file';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';
import { ReportExportService } from './report-export.service';
import { ReportPreviewComponent } from './report-preview.component';
import { isCsvReport, isReportData, isReportPeriod, validReportDate } from './report.models';
import type { ReportData, ReportPeriod } from './report.models';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../paneles/board-date-filter.component';

const periods = [
  { value: 'mes', label: 'Últimos 30 días' },
  { value: 'trimestre', label: 'Últimos 90 días' },
  { value: 'anio', label: 'Último año' },
  { value: 'rango', label: 'Elegir fechas' },
] as const;
const metrics = [
  { key: 'ingresosUSD', label: 'Ingresos', unit: 'USD' },
  { key: 'costoOperativoUSD', label: 'Costos', unit: 'USD' },
  { key: 'ganancia', label: 'Ganancia', unit: 'USD' },
] as const;

@Component({
  selector: 'app-report-workspace',
  templateUrl: './report-workspace.component.html',
  styleUrl: './report-workspace.component.scss',
  imports: [ConteoDirective, WebAyudaComponent, WebSkeletonComponent, DatePipe, IonIcon, MenuComponent, WebChartComponent, ReportPreviewComponent, BoardDateFilterComponent, WebToastComponent],
})
export class ReportWorkspaceComponent {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly reportExport = inject(ReportExportService);
  private readonly refreshRequest = signal(0);
  private readonly lifetime = new AbortController();
  private readonly preview = viewChild.required(ReportPreviewComponent);

  readonly periods = periods;
  /** En Administración no se comparte el enlace: el reporte se exporta o se imprime. */
  readonly admin = computed(() => this.session.session()?.usuario.rol === 'admin');
  readonly appliedRange = computed<BoardDateRange>(() => ({
    from: this.query().get('desde') ?? '', to: this.query().get('hasta') ?? '',
  }));
  readonly draftRange = linkedSignal(() => this.appliedRange());
  readonly validDraft = computed(() => this.validRange(this.draftRange()));
  readonly rangePending = computed(() => this.period() === 'rango' && !this.validRange(this.appliedRange()));
  readonly metrics = metrics;
  readonly icons = { documentTextOutline, downloadOutline, gridOutline, linkOutline, refreshOutline };
  readonly period = computed<ReportPeriod>(() => {
    const value = this.query().get('periodo') ?? '';
    return isReportPeriod(value) ? value : 'mes';
  });
  readonly metric = signal<(typeof metrics)[number]>(metrics[0]);
  readonly report = signal<ReportData | null>(null);
  readonly loading = signal(true);
  readonly exporting = signal<'csv' | 'pdf' | 'excel' | 'preview' | null>(null);
  readonly canExport = computed(() => this.report() !== null && !this.loading() && this.exporting() === null);
  readonly error = signal('');
  readonly exportError = signal('');
  readonly shareUrl = signal('');
  readonly notice = new TimedNotice();
  readonly updatedAt = signal<Date | null>(null);
  readonly chart = computed(() => {
    const report = this.report();
    const key = this.metric().key;
    return (report?.evolucionIngresos ?? []).map((row) => ({
      label: `${row.mes} ${row.anio}`,
      value: key === 'ganancia' ? row.ingresosUSD - row.costoOperativoUSD : row[key],
    }));
  });
  readonly selectedMonthLabel = linkedSignal({ source: this.report, computation: (): string => '' });
  readonly selectedMonth = computed(() => this.report()?.evolucionIngresos
    .find((row) => `${row.mes} ${row.anio}` === this.selectedMonthLabel()));
  readonly totalViajes = computed(() => (this.report()?.cargaPorRuta ?? [])
    .reduce((total, route) => total + route.viajes, 0));
  readonly punctualitySummary = computed(() => {
    const report = this.report();
    if (!report) return '';
    const total = this.totalViajes();
    return total
      ? `Puntualidad del periodo: ${formatPercent(report.puntualidad)} de ${plural(total, 'viaje', 'viajes')}`
      : 'Sin viajes para calcular puntualidad';
  });
  /** Rutas de mayor a menor carga; la barra es relativa a la primera. */
  readonly routes = computed(() => {
    const routes = [...this.report()?.cargaPorRuta ?? []].sort((a, b) => b.toneladas - a.toneladas);
    const [total, max] = [routes.reduce((sum, route) => sum + route.toneladas, 0), Math.max(1, routes[0]?.toneladas ?? 0)];
    return routes.map(route => ({ ...route, bar: 100 * route.toneladas / max, share: total ? 100 * route.toneladas / total : 0 }));
  });
  /** Suma de los meses de la gráfica; `null` si en ninguno hubo movimiento. */
  readonly balance = computed(() => {
    const meses = (this.report()?.evolucionIngresos ?? []).map(mes => ({ label: `${mes.mes} ${mes.anio}`, ...mes, ganancia: mes.ingresosUSD - mes.costoOperativoUSD }))
      .filter(mes => mes.ingresosUSD || mes.costoOperativoUSD);
    if (!meses.length) return null;
    const suma = (campo: 'ingresosUSD' | 'costoOperativoUSD' | 'ganancia') => meses.reduce((total, mes) => total + mes[campo], 0);
    const [ingresos, costos, ganancia] = [suma('ingresosUSD'), suma('costoOperativoUSD'), suma('ganancia')];
    const orden = [...meses].sort((a, b) => b.ganancia - a.ganancia);
    return {
      ingresos, costos, ganancia, mejor: orden[0], peor: orden.length > 1 ? orden.at(-1)! : null,
      parte: ingresos > 0 ? Math.min(100, 100 * costos / ingresos) : 100,
      quedan: ingresos > 0 && ganancia > 0 ? Math.round(100 * ganancia / ingresos) : 0,
    };
  });
  /** Con pocas rutas el balance completa su columna; con muchas va debajo, a todo el ancho. */
  readonly wideBalance = computed(() => this.routes().length > 4);
  readonly trips = (count: number): string => plural(count, 'viaje', 'viajes');
  readonly periodLabel = computed(() => {
    if (this.period() === 'rango') {
      const { from, to } = this.appliedRange();
      if (this.validRange({ from, to })) return `${from.split('-').reverse().join('/')} – ${to.split('-').reverse().join('/')}`;
    }
    return periods.find(({ value }) => value === this.period())?.label ?? '';
  });
  readonly trendRange = computed(() => {
    const data = this.report()?.evolucionIngresos ?? [];
    const first = data[0];
    const last = data.at(-1);
    if (first && first === last) return `${first.mes} ${first.anio}`;
    return first && last
      ? `${first.mes} ${first.anio} – ${last.mes} ${last.anio}`
      : 'Sin evolución mensual disponible';
  });

  readonly formatNumber = formatNumber;
  readonly formatCurrency = formatMoney;
  readonly formatPercent = formatPercent;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const account = this.session.session();
      const period = this.period();
      const range = this.appliedRange();
      this.refreshRequest();
      this.report.set(null);
      this.error.set('');
      this.exportError.set('');
      this.shareUrl.set('');
      this.updatedAt.set(null);

      if (account?.usuario.rol !== 'gerente' && account?.usuario.rol !== 'admin') {
        this.loading.set(false);
        this.error.set('Inicia sesión para consultar los reportes.');
        return;
      }
      if (period === 'rango' && !this.validRange(range)) {
        this.loading.set(false);
        return;
      }

      const request = new AbortController();
      this.loading.set(true);
      void this.loadReport(account.accessToken, period, range, request.signal);
      onCleanup(() => request.abort());
    });
  }

  setPeriod(value: string): void {
    if (!isReportPeriod(value) || this.exporting()) return;
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: {
        periodo: value, ...(value !== 'rango' && (this.appliedRange().from || this.appliedRange().to) ? { desde: null, hasta: null } : {}),
      }, queryParamsHandling: 'merge', replaceUrl: true,
    });
  }

  applyRange(): void {
    if (!this.validDraft() || this.exporting()) return;
    const { from, to } = this.draftRange();
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: { periodo: 'rango', desde: from, hasta: to },
      queryParamsHandling: 'merge', replaceUrl: true,
    });
  }

  async shareReport(): Promise<void> {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.set('periodo', this.period());
    const copied = await copyText(url.href);
    this.shareUrl.set(copied ? '' : url.href);
    if (copied) this.notice.show('Enlace copiado.');
  }

  setMetric(value: string): void {
    const metric = metrics.find((option) => option.key === value);
    if (metric) this.metric.set(metric);
  }

  /** Pulsar el mes elegido lo quita. */
  toggleMonth(label: string): void {
    this.selectedMonthLabel.update(current => current === label ? '' : label);
  }

  reload(): void {
    this.refreshRequest.update((revision) => revision + 1);
  }

  async downloadCsv(): Promise<void> {
    if (this.exporting() || this.rangePending()) return;
    const account = this.session.session();
    if (!account) {
      this.exportError.set('Inicia sesión para descargar el reporte.');
      return;
    }

    this.exporting.set('csv');
    this.exportError.set('');
    try {
      const endpoint = this.reportEndpoint(this.period(), this.appliedRange(), true);
      const response = await webRequest(endpoint, { token: account.accessToken, signal: this.lifetime.signal });
      if (response.status === 401) {
        this.expireSession(account.accessToken);
        return;
      }
      if (!response.ok) throw new Error('CSV request failed');

      const csv = await readWebData(response);
      if (!isCsvReport(csv)) {
        throw new Error('Invalid CSV response');
      }
      if (!this.canDownload(account.accessToken)) return;
      downloadFile(csvFile(csv.csvContent, `naviport-reporte-${this.period()}-${fileDay()}.csv`));
      this.notice.show('CSV descargado.');
    } catch {
      if (!this.lifetime.signal.aborted) this.exportError.set('No pudimos generar el CSV. Inténtalo de nuevo.');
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

  async openPreview(): Promise<void> {
    await this.exportFile('preview');
  }

  private async exportFile(format: 'pdf' | 'excel' | 'preview'): Promise<void> {
    const report = this.report();
    const account = this.session.session();
    if (!report || !account || this.exporting()) return;

    this.exporting.set(format);
    this.exportError.set('');
    try {
      // Siempre el reporte completo, con el nombre de quien lo genera.
      const details = [report, this.periodLabel(), this.totalViajes(), account.usuario.nombre.trim()] as const;
      const file = format === 'excel' ? await this.reportExport.createExcel(...details)
        : await this.reportExport.createPdf(...details);
      if (!this.canDownload(account.accessToken)) return;
      if (format === 'preview') this.preview().open(file);
      else downloadFile(file);
    } catch {
      this.exportError.set(format === 'preview'
        ? 'No pudimos abrir la vista previa. Inténtalo de nuevo.'
        : `No pudimos generar el archivo ${format.toUpperCase()}. Inténtalo de nuevo.`);
    } finally {
      this.exporting.set(null);
    }
  }

  private canDownload(token: string): boolean {
    return !this.lifetime.signal.aborted && this.session.session()?.accessToken === token;
  }

  private validRange(range: BoardDateRange): boolean {
    return validReportDate(range.from) && validReportDate(range.to) && !invalidBoardRange(range);
  }

  private reportEndpoint(period: ReportPeriod, range: BoardDateRange, csv = false): string {
    const query = new URLSearchParams(period === 'rango' ? { desde: range.from, hasta: range.to } : { periodo: period });
    return `kpis/reportes${period === 'rango' ? '/rango' : ''}${csv ? '/exportar-csv' : ''}?${query}`;
  }

  private async loadReport(token: string, period: ReportPeriod, range: BoardDateRange, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest(this.reportEndpoint(period, range), { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.expireSession(token);
        return;
      }
      if (!response.ok) throw new Error('Report request failed');

      const report = await readWebData(response);
      if (!isReportData(report) || report.periodo !== period) {
        throw new Error('Invalid report response');
      }
      if (period === 'rango' && (report.desde !== range.from || report.hasta !== range.to)) {
        throw new Error('Unexpected report range');
      }
      if (signal.aborted) return;
      this.report.set(report);
      this.updatedAt.set(new Date());
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar los reportes. Inténtalo de nuevo.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private expireSession(token: string): void {
    if (this.session.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: this.router.url },
        replaceUrl: true,
      });
    }
  }
}
