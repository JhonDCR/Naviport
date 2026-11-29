import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { isSourceMetric, metricLabels, targetFor, type BoardWidget, type SourceMetric } from './board-layout';
import { normalized, periodRows, printNumber, routeSeriesLabels, rowValue, sourceValue, stackedSegments, states, tripRow, unitFor, widgetSeries, type SourceValue, type Trip, type TripRow } from './board-data';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { NgTemplateOutlet } from '@angular/common';
import { WebChartComponent } from '../charts/web-chart.component';
import { BoardMapComponent } from './board-map.component';

type SortKey = 'code' | 'route' | 'date' | 'state' | 'value';
const pageSize = 5;
const maxAttentionRows = 5;
const collator = new Intl.Collator('es-EC', { numeric: true, sensitivity: 'base' });
type SourceState = { value: SourceValue } | { error: string };
interface AttentionRow {
  reference: string;
  route: string;
  date: string;
  attention: string;
}

@Component({
  selector: 'app-board-widget',
  templateUrl: './board-widget.component.html',
  styleUrl: './board-widget.component.scss',
  imports: [WebChartComponent, BoardMapComponent, WebSkeletonComponent, NgTemplateOutlet],
})
export class BoardWidgetComponent {
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly back = viewChild<ElementRef<HTMLButtonElement>>('back');
  private readonly detail = viewChild<ElementRef<HTMLDialogElement>>('detail');
  readonly widget = input.required<BoardWidget>();
  readonly trips = input.required<readonly Trip[]>();
  readonly from = input('');
  readonly to = input('');
  readonly filterSelection = output<{ label: string; codes: string[] }>();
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
  readonly sourceGroupError = computed(() => Object.values(this.sources()).some(result => 'error' in result));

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
          (error: unknown) => update({ error: error instanceof Error ? error.message : 'Fuente no disponible.' }),
        );
      }
    });
  }
  readonly mapTrips = computed(() => {
    const codes = new Set(this.filtered().map(row => row.code));
    return this.trips().filter(trip => codes.has(trip.codigo)
      && (trip.estado === 'en_ruta' || trip.estado === 'retrasado')
      && trip.ultimaPosicion?.coordinates?.length === 2);
  });
  readonly points = computed(() => {
    const widget = this.widget();
    const routeLabels = widget.kind === 'stackedArea'
      ? routeSeriesLabels(this.filtered(), widget.metric)
      : undefined;
    return this.series().groups.map(({ label, value, rows, dimensions }) => ({
      label,
      value,
      dimensions,
      secondary: widget.kind === 'dual'
        ? (() => {
          const revenue = widgetSeries(rows, 'kpi', 'estimatedRevenue').total;
          const margin = widgetSeries(rows, 'kpi', 'estimatedMargin').total;
          return revenue && margin !== null ? margin / revenue * 100 : null;
        })()
        : undefined,
      segments: ['stacked', 'stackedHorizontal', 'stackedArea'].includes(widget.kind)
        ? stackedSegments(rows, widget.metric, widget.kind === 'stackedArea', routeLabels)
        : undefined,
    }));
  });
  readonly attentionRows = computed<AttentionRow[]>(() => {
    const alertState = this.sources().alerts;
    const alerts = alertState && 'value' in alertState ? alertState.value.items ?? [] : [];
    const trips = this.filtered();
    const byCode = new Map(trips.map(row => [row.code, row]));
    const seen = new Set<string>();
    const rows: AttentionRow[] = [];
    for (const alert of alerts) {
      const reference = String(alert['referencia'] ?? alert['reference'] ?? '');
      if (!reference || seen.has(reference)) continue;
      seen.add(reference);
      const trip = byCode.get(reference);
      const type = String(alert['tipo'] ?? alert['type'] ?? 'Alerta crítica');
      rows.push({
        reference,
        route: trip?.route ?? '',
        date: trip?.date ?? '',
        attention: `Alerta crítica · ${type}`,
      });
    }
    for (const trip of trips) {
      if (trip.status !== 'retrasado' || seen.has(trip.code)) continue;
      seen.add(trip.code);
      rows.push({ reference: trip.code, route: trip.route, date: trip.date, attention: 'Viaje retrasado' });
    }
    return rows.slice(0, maxAttentionRows);
  });
  readonly selected = linkedSignal({
    source: () => [this.widget().kind, this.widget().metric, this.widget().period, this.from(), this.to()].join('|'),
    computation: (): string | null => null,
  });
  readonly search = linkedSignal({ source: this.selected, computation: () => '' });
  readonly state = linkedSignal({ source: this.selected, computation: () => '' });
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
    const selected = this.selected();
    const all = selected === null ? this.filtered() : this.series().groups.find((group) => group.label === selected)?.rows ?? [];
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
    source: () => [this.search(), this.state(), this.sortKey(), this.descending(), this.selected(), this.from(), this.to(), this.widget().period],
    computation: () => 1,
  });
  readonly page = computed(() => Math.min(this.requestedPage(), this.pages()));
  readonly pageRows = computed(() => this.visibleRows().slice((this.page() - 1) * pageSize, this.page() * pageSize));

  select(label: string): void {
    const group = this.series().groups.find((item) => item.label === label);
    if (!group) return;
    this.selected.set(label);
    this.filterSelection.emit({ label, codes: group.rows.map(row => row.code) });
    afterNextRender(() => {
      const dialog = this.detail()?.nativeElement;
      if (dialog && !dialog.open) dialog.showModal();
      this.back()?.nativeElement.focus();
    }, { injector: this.injector });
  }

  selectTrip(code: string): void {
    const trip = this.trips().find(item => item.codigo === code);
    if (trip) this.filterSelection.emit({ label: trip.codigo, codes: [trip.codigo] });
  }

  selectAttention(reference: string): void {
    this.selectTrip(reference);
  }

  closeDetail(): void {
    const dialog = this.detail()?.nativeElement;
    if (dialog?.open) dialog.close();
    this.selected.set(null);
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>('.open-chart-data')?.focus(),
      { injector: this.injector });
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
