import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { loadAssigned } from '../../shared/paneles/board-api';
import { webRequest, readWebData } from '../../shared/api/web-api';
import { metricLabels, punctualityTarget, type Board, type BoardWidget } from '../../shared/paneles/board-layout';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import { periodRows, tripRoute, tripRow, tripStatusLabels, widgetSeries, type Trip } from '../../shared/paneles/board-data';

@Component({
  selector: 'app-gerente-paneles',
  templateUrl: './gerente-paneles.page.html',
  styleUrl: './gerente-paneles.page.scss',
  imports: [WebSkeletonComponent, BoardDateFilterComponent, BoardWidgetComponent],
})
export class GerentePanelesPage {
  readonly metricLabels = metricLabels;
  private readonly sessions = inject(WebSessionService);
  readonly error = signal('');
  readonly presentationError = signal('');
  readonly presenting = signal(false);
  private readonly presentation = viewChild<ElementRef<HTMLElement>>('presentation');
  private readonly refresh = signal(0);
  constructor() {
    effect(onCleanup => {
      this.refresh();
      const session = this.sessions.session();
      this.assignedBoards.set(null);
      this.trips.set(null);
      this.error.set('');
      if (session?.usuario.rol !== 'gerente') return;
      const controller = new AbortController();
      void this.load(session.accessToken, controller.signal);
      onCleanup(() => controller.abort());
    });
  }
  reload(): void { this.refresh.update(value => value + 1); }
  async fullscreen(): Promise<void> {
    const canvas = this.presentation()?.nativeElement;
    if (!canvas) return;
    this.presentationError.set('');
    try {
      if (document.fullscreenElement === canvas) await document.exitFullscreen();
      else await canvas.requestFullscreen();
    } catch { this.presentationError.set('El navegador no permite pantalla completa.'); }
  }
  syncPresentation(): void {
    this.presenting.set(!!document.fullscreenElement && document.fullscreenElement === this.presentation()?.nativeElement);
  }
  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const boards = await loadAssigned(token, signal);
      if (signal.aborted) return;
      this.assignedBoards.set(boards);
      if (!boards.length) return;
      const response = await webRequest('viajes', { token, signal });
      if (response.status === 401) this.sessions.expire(token);
      if (!response.ok) throw new Error('Request failed');
      const data = await readWebData(response);
      if (!Array.isArray(data) || !data.every(item => item && typeof item.codigo === 'string' && typeof item.estado === 'string')) throw new Error('Invalid trips');
      if (!signal.aborted) this.trips.set(data);
    } catch {
      if (!signal.aborted) this.error.set('No se pudieron cargar los datos del panel.');
    }
  }
  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly selectedBoardId = signal('');
  readonly dateRange = signal<BoardDateRange>({ from: '', to: '' });
  readonly routeFilter = signal('');
  readonly statusFilter = signal('');
  readonly selectedCodes = signal<ReadonlySet<string> | null>(null);
  readonly selectedLabel = signal('');
  readonly statusChoices = Object.entries(tripStatusLabels);
  readonly routes = computed(() => [...new Set((this.trips() ?? []).map(tripRoute))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly filteredTrips = computed(() => {
    const dateRange = this.dateRange();
    const dateRows = periodRows(
      (this.trips() ?? []).map(tripRow),
      dateRange.from,
      dateRange.to,
      'all',
    );
    const visibleCodes = new Set(dateRows.map(row => row.code));
    const selected = this.selectedCodes();
    const route = this.routeFilter();
    const status = this.statusFilter();
    return (this.trips() ?? []).filter(trip =>
      visibleCodes.has(trip.codigo)
      && (!selected || selected.has(trip.codigo))
      && (!route || tripRoute(trip) === route)
      && (!status || trip.estado === status));
  });
  readonly interpretation = computed(() => {
    const rows = this.filteredTrips().map(tripRow);
    const rate = widgetSeries(rows, 'kpi', 'ontime').total;
    if (rate === null) return '';
    const delta = Math.round(rate - punctualityTarget);
    const comparison = delta < 0
      ? `${Math.abs(delta)} pts bajo la meta`
      : delta > 0
        ? `${delta} pts sobre la meta`
        : 'en la meta';
    const delayedByRoute = new Map<string, number>();
    for (const row of rows.filter(item => item.status === 'retrasado')) {
      delayedByRoute.set(row.route, (delayedByRoute.get(row.route) ?? 0) + 1);
    }
    const topDelayedRoute = [...delayedByRoute].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0];
    return `Puntualidad ${Math.round(rate)} %, ${comparison}${topDelayedRoute ? `; la ruta con más retrasos es ${topDelayedRoute[0]}` : ''}.`;
  });

  readonly activeBoard = computed(() => {
    const boards = this.assignedBoards();
    return boards?.find((board) => board.id === this.selectedBoardId()) ?? boards?.[0] ?? null;
  });
  readonly invalidDateRange = computed(() => invalidBoardRange(this.dateRange()));

  selectBoard(id: string): void {
    if (this.assignedBoards()?.some((board) => board.id === id)) {
      this.selectedBoardId.set(id);
      this.clearCrossFilter();
    }
  }

  selectCrossFilter(selection: { label: string; codes: string[] }): void {
    this.selectedCodes.set(new Set(selection.codes));
    this.selectedLabel.set(selection.label);
  }

  clearCrossFilter(): void {
    this.selectedCodes.set(null);
    this.selectedLabel.set('');
  }

  widgetTitle(board: Board, widget: BoardWidget): string {
    if (board.template !== 'executive') return this.metricLabels[widget.metric];
    if (widget.kind === 'kpi') return widget.metric === 'activeTrips' ? 'Indicadores clave' : 'Resultado estimado';
    if (widget.kind === 'stackedArea') return 'Toneladas por ruta';
    if (widget.kind === 'gauge') return 'Puntualidad';
    if (widget.kind === 'dual') return 'Ingresos y margen estimados';
    if (widget.kind === 'donut') return 'Viajes por estado';
    if (widget.kind === 'map') return 'Viajes activos';
    if (widget.kind === 'table') return 'Requiere atención';
    return this.metricLabels[widget.metric];
  }

}
