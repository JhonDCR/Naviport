import { Component, ElementRef, HostListener, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowBackOutline, chevronBack, chevronForward, contractOutline, downloadOutline, expandOutline, funnelOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadAssigned, loadTrips } from '../../shared/paneles/board-api';
import type { Trip } from '../../shared/paneles/board-data';
import { BoardFilters, BoardFiltersComponent } from '../../shared/paneles/board-filters.component';
import { BoardGridComponent } from '../../shared/paneles/board-grid.component';
import { BoardPreviewComponent } from '../../shared/paneles/board-preview.component';
import { templateLabels, type Board, type BoardTemplate } from '../../shared/paneles/board-layout';
import { plural } from '../../shared/ui/format';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';

const messages = {
  boards: 'No se pudieron cargar tus tableros.',
  trips: 'No se pudieron cargar los datos de viajes.',
  fullscreen: 'El navegador no permite pantalla completa.',
} as const;

/** `/gerente/tableros`: tarjetas de los tableros publicados; `?tablero=<id>` abre uno en lectura, con el menú contraído. */
@Component({
  selector: 'app-gerente-tableros',
  templateUrl: './gerente-tableros.page.html',
  styleUrl: './gerente-tableros.page.scss',
  imports: [IonIcon, BoardFiltersComponent, BoardGridComponent, BoardPreviewComponent, WebSkeletonComponent],
  // Con un tablero abierto la página ocupa todo el ancho, como la vista de Administración.
  host: { '[class.is-viewing]': '!!activeBoard()' },
})
export class GerenteTablerosPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly presentation = viewChild<ElementRef<HTMLElement>>('presentation');
  private readonly refresh = signal(0);

  readonly assignedBoards = signal<readonly Board[] | null>(null);
  readonly trips = signal<readonly Trip[] | null>(null);
  readonly error = signal('');
  readonly tripsError = signal('');
  readonly presentationError = signal('');
  readonly presenting = signal(false);
  readonly search = signal('');
  readonly template = signal<BoardTemplate | ''>('');
  readonly filters = new BoardFilters();
  /** Filtros desplegados en pantallas pequeñas; en las demás siempre están a la vista. */
  readonly filtersOpen = signal(false);
  readonly exporting = signal(false);
  readonly exportError = signal('');
  private readonly grid = viewChild(BoardGridComponent);
  readonly plural = plural;
  readonly icons = { arrowBackOutline, chevronBack, chevronForward, contractOutline, downloadOutline, expandOutline, funnelOutline };
  readonly templateLabels = templateLabels;
  readonly activeBoard = computed(() => this.assignedBoards()?.find(board => board.id === this.query().get('tablero')) ?? null);
  readonly templates = computed(() => [...new Set(this.assignedBoards()?.map(board => board.template))]);
  readonly filtering = computed(() => !!(this.search().trim() || this.template()));
  readonly cards = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return (this.assignedBoards() ?? [])
      .filter(board => board.name.toLocaleLowerCase('es-EC').includes(query) && (!this.template() || board.template === this.template()));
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

  clearFilters(): void {
    this.search.set('');
    this.template.set('');
  }

  /** La pantalla completa se pide antes de navegar: el navegador solo la permite dentro del clic. */
  async view(board: Board, fullscreen: boolean): Promise<void> {
    this.filters.reset();
    if (fullscreen) void this.toggleFullscreen();
    await this.openBoard(board.id);
  }

  /** El tablero vecino con contenido, dando la vuelta al llegar al final. */
  sibling(step: 1 | -1): Board {
    const boards = (this.assignedBoards() ?? []).filter(board => board.widgets.length);
    const index = boards.findIndex(board => board.id === this.activeBoard()?.id);
    return boards[(index + step + boards.length) % boards.length];
  }

  /** Cambia de tablero sin salir de la pantalla completa. */
  async go(board: Board): Promise<void> {
    this.filters.reset();
    await this.openBoard(board.id);
  }

  async closeBoard(): Promise<void> {
    if (document.fullscreenElement) await document.exitFullscreen();
    await this.openBoard(null);
  }

  private openBoard(id: string | null): Promise<boolean> {
    return this.router.navigate([], { relativeTo: this.route, queryParams: { tablero: id } });
  }

  async downloadPdf(name: string): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set('');
    try {
      await this.grid()?.downloadPdf(name);
    } catch {
      this.exportError.set('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(false);
    }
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
        queryParams: { acceso: 'login', destino: '/gerente/tableros' },
        replaceUrl: true,
      });
    }
  }
}
