import { Component, ElementRef, HostListener, computed, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { WebSessionService } from '../../acceso/web-session.service';
import { BoardApiError, loadTrips } from '../../shared/paneles/board-api';
import type { Trip } from '../../shared/paneles/board-data';
import { BoardFilters, BoardFiltersComponent } from '../../shared/paneles/board-filters.component';
import { BoardGridComponent, type WidgetMove } from '../../shared/paneles/board-grid.component';
import { boardNameError, makeWidget, maxBoardNameLength, metricsFor, type BoardWidget, type WidgetKind } from '../../shared/paneles/board-layout';
import { TimedNotice, WebToastComponent } from '../../shared/ui/web-toast.component';
import { TableroInspectorComponent } from './tablero-inspector.component';
import { TableroPublicarDialogComponent } from './tablero-publicar-dialog.component';
import { boardStatusLabels, TablerosStore } from './tableros.store';
import { VisualCatalogComponent } from './visual-catalog.component';

const historyLimit = 30;
const saveLabels = { saved: 'Guardado', pending: 'Guardando…', saving: 'Guardando…', error: 'Error al guardar' } as const;
const tripErrors = {
  forbidden: 'Tu cuenta no tiene permiso para consultar los viajes.',
  failed: 'No se pudieron cargar los viajes.',
} as const;

/**
 * Tablero de Administración. `/admin/tableros/:id` lo muestra en lectura y `/admin/tableros/:id/editar`
 * en edición (barra única, filtros, lienzo e inspector acoplado).
 */
@Component({
  selector: 'app-tablero-page',
  imports: [RouterLink, BoardFiltersComponent, BoardGridComponent, TableroInspectorComponent, TableroPublicarDialogComponent,
    VisualCatalogComponent, WebToastComponent],
  templateUrl: './tablero.page.html',
  styleUrl: './tablero.page.scss',
})
export class TableroPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessions = inject(WebSessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly presentation = viewChild<ElementRef<HTMLElement>>('presentation');
  private readonly catalog = viewChild(VisualCatalogComponent);
  private readonly publishDialog = viewChild(TableroPublicarDialogComponent);
  private readonly tripsRetry = signal(0);

  readonly store = inject(TablerosStore);
  readonly editing = this.route.snapshot.data['editing'] === true;
  readonly boardId = toSignal(this.route.paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });
  readonly board = computed(() => this.store.board(this.boardId()));
  readonly widgets = computed(() => this.board()?.widgets ?? []);
  readonly status = computed(() => {
    const board = this.board();
    return board ? this.store.status(board) : 'draft';
  });
  readonly statusLabels = boardStatusLabels;
  readonly saveLabel = computed(() => saveLabels[this.store.saveState()]);
  readonly filters = new BoardFilters();
  readonly trips = signal<Trip[] | null>(null);
  readonly tripsError = signal('');
  readonly notice = new TimedNotice();
  readonly maxNameLength = maxBoardNameLength;

  readonly selectedId = signal<string | null>(null);
  readonly newWidget = signal<BoardWidget | null>(null);
  readonly selected = computed(() => this.newWidget() ?? this.widgets().find(widget => widget.id === this.selectedId()) ?? null);
  readonly selectedIndex = computed(() => this.widgets().findIndex(widget => widget.id === this.selectedId()));
  readonly history = linkedSignal<string, BoardWidget[][]>({ source: this.boardId, computation: () => [] });
  readonly future = linkedSignal<string, BoardWidget[][]>({ source: this.boardId, computation: () => [] });

  readonly nameDraft = linkedSignal(() => this.board()?.name ?? '');
  readonly nameError = signal('');
  readonly presenting = signal(false);

  constructor() {
    effect(() => {
      this.sessions.session();
      this.store.ensureLoaded();
    });
    effect(onCleanup => {
      this.tripsRetry();
      const token = this.sessions.session()?.accessToken;
      this.trips.set(null);
      this.tripsError.set('');
      if (!token) return;
      const controller = new AbortController();
      void this.loadTrips(token, controller.signal);
      onCleanup(() => controller.abort());
    });
  }

  retryTrips(): void {
    this.tripsRetry.update(value => value + 1);
  }

  /** Guardia de salida: guarda lo pendiente y pregunta solo si el servidor lo rechazó. */
  async canLeave(): Promise<boolean> {
    if (await this.store.flush()) return true;
    return confirm('No se pudieron guardar los últimos cambios. ¿Salir de todos modos?');
  }

  // --- Edición de visualizaciones -------------------------------------------------------------------------

  private commit(widgets: BoardWidget[]): void {
    const board = this.board();
    if (!board) return;
    this.history.update(items => [...items.slice(-historyLimit + 1), board.widgets]);
    this.future.set([]);
    this.store.setWidgets(board.id, widgets);
  }

  openCatalog(): void {
    this.catalog()?.openCatalog();
  }

  addWidget(kind: WidgetKind): void {
    const widget = makeWidget(kind, metricsFor(kind)[0]);
    if (kind === 'image') {
      // La imagen necesita una URL válida antes de guardarse (el backend la valida).
      this.selectedId.set(null);
      this.newWidget.set(widget);
      return;
    }
    this.insert(widget);
  }

  insert(widget: BoardWidget): void {
    this.newWidget.set(null);
    this.commit([...this.widgets(), widget]);
    this.selectedId.set(widget.id);
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${widget.id}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  }

  select(id: string): void {
    this.newWidget.set(null);
    this.selectedId.set(id);
  }

  closeInspector(): void {
    const id = this.selectedId();
    this.newWidget.set(null);
    this.selectedId.set(null);
    if (id) this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${id}"]`)?.focus();
  }

  patch(widget: BoardWidget): void {
    // Una visualización nueva que deja de ser imagen ya es válida y se agrega.
    if (this.newWidget()) { this.insert(widget); return; }
    this.commit(this.widgets().map(item => item.id === widget.id ? widget : item));
  }

  move({ id, to }: WidgetMove): void {
    const widgets = [...this.widgets()];
    const from = widgets.findIndex(widget => widget.id === id);
    if (from < 0 || to < 0 || to >= widgets.length || from === to) return;
    widgets.splice(to, 0, ...widgets.splice(from, 1));
    this.commit(widgets);
  }

  remove(id: string): void {
    this.commit(this.widgets().filter(widget => widget.id !== id));
    if (this.selectedId() === id) this.selectedId.set(null);
    this.notice.show('Visualización quitada. Usa Deshacer para recuperarla.');
  }

  undo(): void {
    const board = this.board();
    const previous = this.history().at(-1);
    if (!board || !previous) return;
    this.future.update(items => [...items, board.widgets]);
    this.history.update(items => items.slice(0, -1));
    this.store.setWidgets(board.id, previous);
  }

  redo(): void {
    const board = this.board();
    const next = this.future().at(-1);
    if (!board || !next) return;
    this.history.update(items => [...items, board.widgets]);
    this.future.update(items => items.slice(0, -1));
    this.store.setWidgets(board.id, next);
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (!this.editing || !(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); this.undo(); }
    else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); this.redo(); }
  }

  // --- Nombre, publicación y presentación ---------------------------------------------------------------

  async saveName(input: HTMLInputElement): Promise<void> {
    const board = this.board();
    const name = this.nameDraft().trim();
    if (!board || name === board.name) { this.nameError.set(''); return; }
    const error = boardNameError(name, this.store.boards(), board.id);
    this.nameError.set(error);
    if (error) { input.focus(); return; }
    try {
      await this.store.rename(board.id, name);
      this.notice.show('Nombre actualizado.');
    } catch (failure) {
      this.nameError.set(failure instanceof Error ? failure.message : 'No se pudo guardar el nombre.');
    }
  }

  cancelName(input: HTMLInputElement): void {
    this.nameDraft.set(this.board()?.name ?? '');
    this.nameError.set('');
    input.blur();
  }

  openPublish(): void {
    this.publishDialog()?.open();
  }

  onPublished(recipient: string): void {
    this.notice.show(`Tablero publicado para ${recipient}.`);
  }

  retrySave(): void {
    void this.store.flush();
  }

  async toggleFullscreen(): Promise<void> {
    const element = this.presentation()?.nativeElement;
    if (!element) return;
    try {
      if (document.fullscreenElement === element) await document.exitFullscreen();
      else await element.requestFullscreen();
    } catch {
      this.notice.show('El navegador no permite pantalla completa.');
    }
  }

  /** Esc sale de pantalla completa sin abandonar el tablero. */
  @HostListener('document:fullscreenchange')
  syncFullscreen(): void {
    this.presenting.set(!!document.fullscreenElement && document.fullscreenElement === this.presentation()?.nativeElement);
  }

  private async loadTrips(token: string, signal: AbortSignal): Promise<void> {
    try {
      const trips = await loadTrips(token, signal);
      if (!signal.aborted) this.trips.set(trips);
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof BoardApiError && error.status === 401) {
        if (this.sessions.expire(token)) {
          void this.router.navigate(['/servicios'], { queryParams: { acceso: 'login', destino: this.router.url }, replaceUrl: true });
        }
        return;
      }
      this.tripsError.set(error instanceof BoardApiError && error.status === 403 ? tripErrors.forbidden : tripErrors.failed);
      this.trips.set([]);
    }
  }
}
