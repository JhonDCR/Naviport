import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { documentTextOutline, downloadOutline, gridOutline, refreshOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { webRequest } from '../api/web-api';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebChartComponent } from '../charts/web-chart.component';
import { downloadFile } from '../ui/download-file';
import { ReportExportService, pdfSections, type PdfSection, type ReportChartImage } from './report-export.service';
import { ReportPreviewComponent } from './report-preview.component';
import { isCsvReport, isRecord, isReportData, isReportPeriod, validReportDate } from './report.models';
import type { ReportData, ReportPeriod } from './report.models';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../paneles/board-date-filter.component';

const periods = [
  { value: 'mes', label: 'Último mes' },
  { value: 'trimestre', label: 'Último trimestre' },
  { value: 'anio', label: 'Último año' },
  { value: 'rango', label: 'Rango personalizado' },
] as const;
const metrics = [
  { key: 'ingresosUSD', label: 'Ingresos', unit: 'USD' },
  { key: 'costoOperativoUSD', label: 'Costos operativos', unit: 'USD' },
] as const;

@Component({
  selector: 'app-report-workspace',
  templateUrl: './report-workspace.component.html',
  styleUrl: './report-workspace.component.scss',
  imports: [WebSkeletonComponent, DatePipe, IonIcon, WebChartComponent, ReportPreviewComponent, BoardDateFilterComponent],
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
  private readonly trend = viewChild(WebChartComponent);

  readonly periods = periods;
  readonly pdfSections = pdfSections;
  readonly selectedSections = signal<readonly PdfSection[]>(pdfSections.map(item => item.id));
  readonly appliedRange = computed<BoardDateRange>(() => ({
    from: this.query().get('desde') ?? '', to: this.query().get('hasta') ?? '',
  }));
  readonly draftRange = linkedSignal(() => this.appliedRange());
  readonly validDraft = computed(() => this.validRange(this.draftRange()));
  readonly rangePending = computed(() => this.period() === 'rango' && !this.validRange(this.appliedRange()));
  readonly metrics = metrics;
  readonly icons = { documentTextOutline, downloadOutline, gridOutline, refreshOutline };
  readonly period = computed<ReportPeriod>(() => {
    const value = this.query().get('periodo') ?? '';
    return isReportPeriod(value) ? value : 'mes';
  });
  readonly metric = signal<(typeof metrics)[number]>(metrics[0]);
  readonly report = signal<ReportData | null>(null);
  readonly loading = signal(true);
  readonly exporting = signal<'csv' | 'pdf' | 'excel' | 'preview' | null>(null);
  readonly error = signal('');
  readonly exportError = signal('');
  readonly shareUrl = signal('');
  readonly shareMessage = signal('');
  readonly updatedAt = signal<Date | null>(null);
  readonly chart = computed(() => {
    const report = this.report();
    const key = this.metric().key;
    return (report?.evolucionIngresos ?? []).map((row) => ({
      label: `${row.mes} ${row.anio}`,
      value: row[key],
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
      ? `Puntualidad: ${this.formatPercent(report.puntualidad)} · ${this.formatNumber(total)} analizados`
      : 'Sin viajes para calcular puntualidad';
  });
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
      this.shareMessage.set('');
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

  toggleSection(section: PdfSection, selected: boolean): void {
    this.selectedSections.update(items => selected ? [...new Set([...items, section])] : items.filter(item => item !== section));
  }

  async shareReport(): Promise<void> {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.set('periodo', this.period());
    this.shareUrl.set('');
    try {
      await navigator.clipboard.writeText(url.href);
      this.shareMessage.set('Enlace copiado.');
    } catch {
      this.shareUrl.set(url.href);
      this.shareMessage.set('Selecciona y copia el enlace.');
    }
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

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isCsvReport(payload['data'])) {
        throw new Error('Invalid CSV response');
      }
      if (!this.canDownload(account.accessToken)) return;
      const csv = payload['data'];
      const blob = new Blob(['\uFEFF', csv.csvContent], { type: csv.mimeType });
      const filename = csv.filename.split(/[\\/]/u).at(-1) || `naviport-reporte-${this.period()}.csv`;
      downloadFile({ blob, filename });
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
    const sections = this.selectedSections();
    if (format !== 'excel' && !sections.length) return;

    this.exporting.set(format);
    this.exportError.set('');
    try {
      const image = this.trend()?.exportImage();
      const chart: ReportChartImage | undefined = image ? { ...image, title: this.metric().label } : undefined;
      const details = [report, this.periodLabel(), this.totalViajes()] as const;
      const file = format === 'excel' ? await this.reportExport.createExcel(...details, chart)
        : await this.reportExport.createPdf(...details, chart, sections);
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

      const payload: unknown = await response.json();
      if (!isRecord(payload) || !isReportData(payload['data']) || payload['data'].periodo !== period) {
        throw new Error('Invalid report response');
      }
      if (period === 'rango' && (payload['data'].desde !== range.from || payload['data'].hasta !== range.to)) {
        throw new Error('Unexpected report range');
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
