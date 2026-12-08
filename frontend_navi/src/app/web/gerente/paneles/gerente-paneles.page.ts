import { Component, computed, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadAssigned } from '../../shared/paneles/board-api';
import { assignedBoardText } from '../../shared/paneles/published-text';
import { BoardTextComponent } from '../../shared/paneles/board-text.component';
import { webRequest, readWebData } from '../../shared/api/web-api';
import { metricLabels } from '../../shared/paneles/board-layout';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { BoardWidgetComponent } from '../../shared/paneles/board-widget.component';
import type { Board } from '../../shared/paneles/board-layout';
import { tripRoute, tripStatusLabels, type Trip } from '../../shared/paneles/board-data';

@Component({
  selector: 'app-gerente-paneles',
  templateUrl: './gerente-paneles.page.html',
  styleUrl: './gerente-paneles.page.scss',
  imports: [WebSkeletonComponent, BoardDateFilterComponent, BoardWidgetComponent, BoardTextComponent],
})
export class GerentePanelesPage {
  readonly metricLabels = metricLabels;
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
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
      if (signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!response.ok) throw new Error('Request failed');
      const data = await readWebData(response);
      if (!Array.isArray(data) || !data.every(item => item && typeof item.codigo === 'string' && typeof item.estado === 'string')) throw new Error('Invalid trips');
      if (!signal.aborted) this.trips.set(data);
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof BoardApiError && error.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      this.error.set('No se pudieron cargar los datos del panel.');
    }
  }

  private handleUnauthorized(token: string): void {
    if (this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: '/gerente/dashboard' },
        replaceUrl: true,
      });
    }
  }
  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly selectedBoardId = signal('');
  readonly dateRange = signal<BoardDateRange>({ from: '', to: '' });
  readonly routeFilter = signal('');
  readonly statusFilter = signal('');
  readonly statusChoices = Object.entries(tripStatusLabels);
  readonly routes = computed(() => [...new Set((this.trips() ?? []).map(tripRoute))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly filteredTrips = computed(() => {
    const route = this.routeFilter();
    const status = this.statusFilter();
    return (this.trips() ?? []).filter(trip => (!route || tripRoute(trip) === route) && (!status || trip.estado === status));
  });

  readonly activeBoard = computed(() => {
    const boards = this.assignedBoards();
    return boards?.find((board) => board.id === this.selectedBoardId()) ?? boards?.[0] ?? null;
  });
  readonly publishedText = computed(() => {
    const board = this.activeBoard();
    const user = this.sessions.session()?.usuario;
    return board && user?.rol === 'gerente' ? assignedBoardText(board.id, user.correo) : [];
  });
  readonly invalidDateRange = computed(() => invalidBoardRange(this.dateRange()));

  readonly hasFilters = computed(() => Boolean(this.routeFilter() || this.statusFilter() || this.dateRange().from || this.dateRange().to));

  resetFilters(): void {
    this.routeFilter.set('');
    this.statusFilter.set('');
    this.dateRange.set({ from: '', to: '' });
  }

  selectBoard(id: string): void {
    if (this.assignedBoards()?.some((board) => board.id === id)) this.selectedBoardId.set(id);
  }

}
