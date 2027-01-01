import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { kindLabels, periodLabels, validImageUrl, isSourceMetric, metricLabels, targetFor, widgetLabel, type BoardWidget, type SourceMetric } from './board-layout';
import {
  normalized, periodRows, printNumber, rowValue, SourceDeniedError, sourceValue, states, tripRow, unitFor, widgetSeries,
  type SourceValue, type Trip, type TripRow,
} from './board-data';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { NgTemplateOutlet } from '@angular/common';
import { WebChartComponent } from '../charts/web-chart.component';
import { BoardMapComponent } from './board-map.component';
import { tableroPdf, type BloqueTablero } from '../documentos/tablero-pdf';
import { downloadFile } from '../ui/download-file';
import { FiltroActivoComponent } from '../ui/filtro-activo.component';
import { PanelDetalleComponent } from '../ui/panel-detalle.component';
import { plural } from '../ui/format';
import type { BoardSelection } from './board-filters.component';

type SortKey = 'code' | 'route' | 'date' | 'state' | 'value';
const pageSize = 5;
const collator = new Intl.Collator('es-EC', { numeric: true, sensitivity: 'base' });
/** `denied`: la cuenta no tiene permiso; se informa sin ofrecer reintentar. */
type SourceState = { value: SourceValue } | { error: string; denied: boolean };

/** Dos decimales, como la cifra que se ve en la tarjeta. */
const figureFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

@Component({
  selector: 'app-board-widget',
  templateUrl: './board-widget.component.html',
  styleUrl: './board-widget.component.scss',
  imports: [BoardMapComponent, FiltroActivoComponent, NgTemplateOutlet, PanelDetalleComponent, WebChartComponent, WebSkeletonComponent],
})
export class BoardWidgetComponent {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly detail = viewChild(PanelDetalleComponent);
  private readonly chart = viewChild(WebChartComponent);
  readonly widget = input.required<BoardWidget>();
  readonly validImageUrl = validImageUrl;
  readonly failedImage = linkedSignal({ source: () => this.widget().imageUrl, computation: () => false });
  readonly trips = input.required<readonly Trip[]>();
  readonly from = input('');
  readonly to = input('');
  /** Selección del tablero cuando se hizo en esta visualización. */
  readonly selection = input<BoardSelection | null>(null);
  /** Filtros aplicados al tablero; encabeza el PDF. */
  readonly scope = input('');
  readonly filterSelection = output<BoardSelection>();
  readonly clearSelection = output<void>();
  readonly exporting = signal(false);
  readonly exportError = signal('');
  readonly states = states;
  readonly print = printNumber;
  readonly metricLabels = metricLabels;
  private readonly rows = computed(() => this.trips().map(tripRow));
  private readonly filtered = computed(() => periodRows(this.rows(), this.from(), this.to(), this.widget().period));
  readonly series = computed(() => widgetSeries(this.filtered(), this.widget().kind, this.widget().metric));
  readonly kpiVariant = computed(() => this.widget().kpiVariant ?? 'trend');
  readonly target = computed(() => targetFor(this.widget()));
  private readonly session = inject(WebSessionService);
  private readonly sources = signal<Partial<Record<SourceMetric, SourceState>>>({});
  readonly retrySource = signal(0);
  readonly groupMetrics = computed(() => {
    const widget = this.widget();
    return widget.groupMetrics?.length ? widget.groupMetrics : [widget.metric];
  });
  readonly external = computed(() => isSourceMetric(this.widget().metric));
  readonly source = computed(() => {
    const metric = this.widget().metric;
    return isSourceMetric(metric) ? this.sources()[metric] : undefined;
  });
  readonly kpiCards = computed(() => {
    return this.groupMetrics().map(metric => {
      if (!isSourceMetric(metric)) return { metric, value: widgetSeries(this.filtered(), 'kpi', metric).total, unit: unitFor(metric), note: '' };
      const result = this.sources()[metric];
      if (result && 'value' in result) return { metric, value: result.value.total, unit: result.value.unit, note: result.value.scope };
      return { metric, value: null, unit: '', note: result && 'error' in result ? result.error : 'Cargando…' };
    });
  });
  /** Solo los fallos que pueden resolverse al reintentar; la falta de permiso no cuenta. */
  readonly sourceGroupError = computed(() => Object.values(this.sources()).some(result => 'error' in result && !result.denied));

  constructor() {
    effect(onCleanup => {
      this.retrySource();
      const widget = this.widget();
      const metrics = widget.kind === 'kpi' && this.kpiVariant() === 'group' ? this.groupMetrics() : [widget.metric];
      const token = this.session.session()?.accessToken;
      this.sources.set({});
      if (!token) return;
      let active = true;
      onCleanup(() => { active = false; });
      for (const metric of metrics.filter(isSourceMetric)) {
        const update = (result: SourceState) => {
          if (active) this.sources.update(current => ({ ...current, [metric]: result }));
        };
        void sourceValue(metric, token, this.from(), this.to(), widget.period).then(
          value => update({ value }),
          (error: unknown) => update({
            error: error instanceof Error ? error.message : 'Fuente no disponible.', denied: error instanceof SourceDeniedError,
          }),
        );
      }
    });
  }
  readonly mapTrips = computed(() => {
    const codes = new Set(this.filtered().map(row => row.code));
    return this.trips().filter(trip => codes.has(trip.codigo) && trip.ultimaPosicion?.coordinates?.length === 2);
  });
  /** Sin datos queda vacía, pero la gráfica sigue ahí: al quitar el filtro vuelve sin dibujarse de cero. */
  readonly points = computed(() => this.series().total === null ? [] : this.series().groups.map(({ label, value, rows, dimensions, partial }) => ({ label, value, dimensions, partial,
    secondary: this.widget().kind === 'dual' ? widgetSeries(rows, 'kpi', 'ontime').total : undefined,
    segments: ['stacked', 'stackedHorizontal', 'stackedArea'].includes(this.widget().kind) ? Object.fromEntries(states.map(state => [state,
      rows.filter(row => row.state === state).reduce((sum, row) => sum + (rowValue(row, this.widget().metric) ?? 0), 0)])) : undefined,
  })));
  readonly selectedLabel = computed(() => this.selection()?.label ?? null);
  /** La tabla y el mapa ya muestran los viajes: el panel lateral es solo para lo elegido en una gráfica. */
  readonly chartSelection = computed(() => ['table', 'map'].includes(this.widget().kind) ? null : this.selection());
  readonly search = linkedSignal({ source: this.selectedLabel, computation: () => '' });
  readonly state = linkedSignal({ source: this.selectedLabel, computation: () => '' });
  readonly sortKey = signal<SortKey>('date');
  readonly descending = signal(true);
  readonly tableMetric = computed(() => ['trips', 'states', 'routes'].includes(this.widget().metric) ? 'containers' : this.widget().metric);
  readonly columnName = computed(() => {
    switch (this.tableMetric()) {
      case 'tonnes': return 'Carga (t)';
      case 'occupancy': return 'Ocupación (%)';
      case 'ontime': return 'En plazo';
      default: return 'Contenedores';
    }
  });
  readonly tableTotal = computed(() => {
    const metric = this.tableMetric();
    const values = this.visibleRows().map(row => rowValue(row, metric)).filter((value): value is number => value !== null);
    if (!values.length) return null;
    return metric === 'tonnes' || metric === 'containers'
      ? values.reduce((sum, value) => sum + value, 0)
      : values.reduce((sum, value) => sum + value, 0) / values.length;
  });
  readonly tableTotalLabel = computed(() =>
    ['occupancy', 'ontime'].includes(this.tableMetric()) ? 'Media' : 'Total');
  private readonly visibleRows = computed(() => {
    const selection = this.chartSelection();
    const all = selection ? this.filtered().filter(row => selection.codes.includes(row.code)) : this.filtered();
    const term = normalized(this.search());
    const state = this.state();
    const key = this.sortKey();
    const metric = this.tableMetric();
    const direction = this.descending() ? -1 : 1;
    return all.filter((row) => (!state || state === row.state) && (!term || row.search.includes(term))).sort((a, b) => {
      const left = key === 'value' ? rowValue(a, metric) : a[key];
      const right = key === 'value' ? rowValue(b, metric) : b[key];
      if (left === null || right === null) return Number(left === null) - Number(right === null);
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right : collator.compare(String(left), String(right));
      return direction * comparison || collator.compare(a.code, b.code);
    });
  });
  readonly count = computed(() => this.visibleRows().length);
  readonly pages = computed(() => Math.max(1, Math.ceil(this.count() / pageSize)));
  readonly requestedPage = linkedSignal({
    source: () => [this.search(), this.state(), this.sortKey(), this.descending(), this.selectedLabel(), this.from(), this.to(), this.widget().period],
    computation: () => 1,
  });
  readonly page = computed(() => Math.min(this.requestedPage(), this.pages()));
  readonly pageRows = computed(() => this.visibleRows().slice((this.page() - 1) * pageSize, this.page() * pageSize));

  readonly detailContext = computed(() => plural(this.chartSelection()?.codes.length ?? 0, 'viaje', 'viajes'));

  select(label: string): void {
    const group = this.series().groups.find((item) => item.label === label);
    if (group) this.filterSelection.emit({ label, codes: group.rows.map(row => row.code), source: this.widget().id });
  }

  selectTrip(code: string): void {
    const fromChart = this.chartSelection() !== null;
    this.detail()?.close();
    this.filterSelection.emit({ label: code, codes: [code], source: this.widget().id, ...(fromChart ? { narrowed: true } : {}) });
  }

  openDetail(): void {
    this.detail()?.open();
  }

  /** Quitar el filtro retira el botón pulsado: el foco pasa a la visualización. */
  clear(): void {
    this.clearSelection.emit();
    afterNextRender(() => {
      if (document.activeElement === document.body) this.host.nativeElement.querySelector<HTMLElement>('.open-chart-data, [data-code]')?.focus();
    }, { injector: this.injector });
  }

  /** Contenido de la visualización para el PDF; `null` si es una imagen decorativa. */
  documentBlock(): BloqueTablero | null {
    const widget = this.widget();
    if (widget.kind === 'image') return null;
    const block = { titulo: widgetLabel(widget), detalle: `${kindLabels[widget.kind]} · ${periodLabels[widget.period]}` };
    if (widget.kind === 'kpi') {
      const figure = (etiqueta: string, value: number | null, unit: string) =>
        ({ etiqueta, valor: value === null ? 'Sin datos' : `${figureFormat.format(value)} ${unit}`.trim() });
      if (this.kpiVariant() === 'group') {
        return { ...block, cifras: this.kpiCards().map(card => figure(metricLabels[card.metric], card.value, card.unit)) };
      }
      const source = this.source();
      const { total, unit } = this.external() ? (source && 'value' in source ? source.value : { total: null, unit: '' }) : this.series();
      return { ...block, cifras: [figure(block.titulo, total, unit)] };
    }
    if (widget.kind === 'table' || widget.kind === 'map') {
      const codes = new Set(this.mapTrips().map(trip => trip.codigo));
      const rows = widget.kind === 'map' ? this.visibleRows().filter(row => codes.has(row.code)) : this.visibleRows();
      return { ...block, tabla: {
        encabezados: ['Viaje', 'Buque', 'Ruta', 'Salida', 'Estado', this.columnName()], derecha: [5],
        filas: rows.map(row => [row.code, row.vessel, row.route, row.date ? row.date.split('-').reverse().join('/') : 'Sin fecha', row.state, this.cellValue(row)]),
        pie: rows.length && widget.kind === 'table' ? [this.tableTotalLabel(), '', '', '', '', printNumber(this.tableTotal())] : undefined,
      } };
    }
    const chart = this.chart();
    return { ...block, imagen: chart?.paperImage(), tabla: chart?.documentTable() };
  }

  /** «Descargar PDF» de una gráfica: el mismo documento del tablero, solo con ella. */
  async downloadPdf(): Promise<void> {
    const block = this.documentBlock();
    if (!block || this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set('');
    try {
      downloadFile(await tableroPdf({
        nombre: block.titulo, filtros: this.scope() || 'Sin filtros', viajes: this.filtered().length,
        autor: this.session.session()?.usuario.nombre ?? '', bloques: [block],
      }));
    } catch {
      this.exportError.set('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(false);
    }
  }

  sort(key: SortKey): void {
    this.descending.set(this.sortKey() === key ? !this.descending() : key === 'date' || key === 'value');
    this.sortKey.set(key);
  }

  ariaSort(key: SortKey): string | null {
    return key !== this.sortKey() ? null : this.descending() ? 'descending' : 'ascending';
  }

  cellValue(row: TripRow): string {
    const metric = this.tableMetric();
    const value = rowValue(row, metric);
    if (metric === 'ontime' && value !== null) return value === 100 ? 'Sí' : 'No';
    return printNumber(value);
  }

  statusClass(status: Trip['estado']): string {
    return `state-${status}`;
  }

}
