import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadAssigned, loadTrips } from '../../shared/paneles/board-api';
import type { Trip } from '../../shared/paneles/board-data';
import { BoardCornersButtonComponent } from '../../shared/paneles/board-appearance';
import { BoardFilters, BoardFiltersComponent } from '../../shared/paneles/board-filters.component';
import { BoardGridComponent } from '../../shared/paneles/board-grid.component';
import type { Board } from '../../shared/paneles/board-layout';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';

const messages = {
  boards: 'No se pudieron cargar tus tableros.',
  trips: 'No se pudieron cargar los datos de viajes.',
  fullscreen: 'El navegador no permite pantalla completa.',
} as const;

/** `/gerente/dashboard`: visor de solo lectura de los tableros publicados para el gerente. */
@Component({
  selector: 'app-gerente-paneles',
  templateUrl: './gerente-paneles.page.html',
  styleUrl: './gerente-paneles.page.scss',
  imports: [BoardCornersButtonComponent, BoardFiltersComponent, BoardGridComponent, WebSkeletonComponent],
})
export class GerentePanelesPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly presentation = viewChild<ElementRef<HTMLElement>>('presentation');
  private readonly refresh = signal(0);

  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly error = signal('');
  readonly tripsError = signal('');
  readonly presentationError = signal('');
  readonly presenting = signal(false);
  readonly selectedBoardId = signal('');
  readonly filters = new BoardFilters();
  readonly activeBoard = computed(() => {
    const boards = this.assignedBoards();
    return boards?.find(board => board.id === this.selectedBoardId()) ?? boards?.[0] ?? null;
  });

  constructor() {
    effect(onCleanup => {
      this.refresh();
      const session = this.sessions.session();
      this.assignedBoards.set(null);
      this.trips.set(null);
      this.error.set('');
      this.tripsError.set('');
      if (session?.usuario.rol !== 'gerente') return;
      const controller = new AbortController();
      void this.load(session.accessToken, controller.signal);
      onCleanup(() => controller.abort());
    });
  }

  reload(): void {
    this.refresh.update(value => value + 1);
  }

  selectBoard(id: string): void {
    if (this.assignedBoards()?.some(board => board.id === id)) this.selectedBoardId.set(id);
  }

  async toggleFullscreen(): Promise<void> {
    const element = this.presentation()?.nativeElement;
    if (!element) return;
    this.presentationError.set('');
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      this.presentationError.set(messages.fullscreen);
    }
  }

  @HostListener('document:fullscreenchange')
  syncPresentation(): void {
    this.presenting.set(!!document.fullscreenElement && document.fullscreenElement === this.presentation()?.nativeElement);
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const boards = await loadAssigned(token, signal);
      if (signal.aborted) return;
      this.assignedBoards.set(boards);
      if (!boards.length) return;
    } catch (error) {
      if (!signal.aborted) this.fail(error, token, () => this.error.set(messages.boards));
      return;
    }
    try {
      const trips = await loadTrips(token, signal);
      if (!signal.aborted) this.trips.set(trips);
    } catch (error) {
      if (signal.aborted) return;
      this.fail(error, token, () => {
        this.tripsError.set(messages.trips);
        this.trips.set([]);
      });
    }
  }

  /** 401: cierra la sesión y vuelve al acceso con este visor como destino. Otros errores se muestran. */
  private fail(error: unknown, token: string, show: () => void): void {
    if (!(error instanceof BoardApiError && error.status === 401)) { show(); return; }
    if (this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: '/gerente/dashboard' },
        replaceUrl: true,
      });
    }
  }
}
