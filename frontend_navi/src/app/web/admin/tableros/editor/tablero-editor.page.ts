import { Component, ElementRef, HostListener, computed, effect, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addOutline, arrowBackOutline, arrowRedoOutline, arrowUndoOutline, eyeOutline, paperPlaneOutline } from 'ionicons/icons';
import { map } from 'rxjs';
import { WebSessionService } from '../../../acceso/web-session.service';
import { BoardCornersButtonComponent } from '../../../shared/paneles/board-appearance';
import { BoardFilters, BoardFiltersComponent } from '../../../shared/paneles/board-filters.component';
import { BoardGridComponent, type WidgetInsert, type WidgetPlace } from '../../../shared/paneles/board-grid.component';
import { placeAll, placeWidget, withCells } from '../../../shared/paneles/board-placement';
import { boardNameError, makeWidget, maxBoardNameLength, maxBoardWidgets, metricsFor, visualCatalog, type BoardWidget, type WidgetKind } from '../../../shared/paneles/board-layout';
import { TimedNotice, WebToastComponent } from '../../../shared/ui/web-toast.component';
import { TableroEstadoComponent } from '../tablero-estado.component';
import { boardStatusLabels, TablerosStore } from '../tableros.store';
import { tripsResource } from '../trips-resource';
import { TableroInspectorComponent } from './tablero-inspector.component';
import { ConfirmDialogComponent } from '../../../shared/ui/confirm-dialog.component';
import { TableroPublicarDialogComponent } from './tablero-publicar-dialog.component';
import { VisualCatalogComponent } from './visual-catalog.component';
import { WidgetHistory } from './widget-history';

const saveLabels = { saved: 'Guardado', pending: 'Guardando…', saving: 'Guardando…', error: 'Cambios sin guardar' } as const;

/** Lado y desplazamiento del panel flotante de propiedades (se arrastra desde su cabecera). */
interface PanelPlacement { side: 'left' | 'right'; x: number; y: number }

/**
 * `/admin/tableros/:id/editar`: barra del tablero, fila de herramientas (Agregar, filtros, apariencia, contador) y
 * lienzo a todo el ancho. Clic en una tarjeta solo la selecciona; el lápiz, doble clic o Enter abren las propiedades en un
 * panel flotante que no reduce el lienzo: aparece del lado contrario a la tarjeta y se puede arrastrar. En pantallas
 * estrechas es una hoja inferior.
 */
@Component({
  selector: 'app-tablero-editor-page',
  imports: [ConfirmDialogComponent, RouterLink, IonIcon, BoardCornersButtonComponent, BoardFiltersComponent, BoardGridComponent, TableroEstadoComponent, TableroInspectorComponent,
    TableroPublicarDialogComponent, VisualCatalogComponent, WebToastComponent],
  templateUrl: './tablero-editor.page.html',
  styleUrl: './tablero-editor.page.scss',
})
export class TableroEditorPage {
  private readonly route = inject(ActivatedRoute);
  private readonly sessions = inject(WebSessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly publishDialog = viewChild(TableroPublicarDialogComponent);
  private readonly leaveDialog = viewChild.required(ConfirmDialogComponent);
  private readonly inspectorPanel = viewChild<ElementRef<HTMLElement>>('inspectorPanel');

  readonly store = inject(TablerosStore);
  readonly data = tripsResource();
  readonly boardId = toSignal(this.route.paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });
  readonly board = computed(() => this.store.board(this.boardId()));
  readonly widgets = computed(() => this.board()?.widgets ?? []);
  readonly status = computed(() => {
    const board = this.board();
    return board ? this.store.status(board) : 'draft';
  });
  readonly statusLabels = boardStatusLabels;
  readonly saveLabel = computed(() => saveLabels[this.store.saveState()]);
  readonly audience = computed(() => {
    const publication = this.store.publications().get(this.boardId());
    if (!publication) return 'Aún no se ha publicado';
    return publication.recipient === '*' ? 'Publicado para todos los gerentes' : 'Publicado para un gerente';
  });
  readonly maxWidgets = maxBoardWidgets;
  readonly full = computed(() => this.widgets().length >= maxBoardWidgets);
  /** Menú flotante «Agregar». */
  readonly catalogOpen = signal(false);
  /** Accesos directos del lienzo vacío. */
  readonly quickStart = (['kpi', 'line', 'bar', 'donut', 'table'] as const).map(kind => ({ kind, ...visualCatalog[kind] }));
  readonly filters = new BoardFilters();
  readonly notice = new TimedNotice();
  readonly maxNameLength = maxBoardNameLength;
  readonly history = new WidgetHistory();
  readonly icons = {
    back: arrowBackOutline, add: addOutline, undo: arrowUndoOutline, redo: arrowRedoOutline, preview: eyeOutline, publish: paperPlaneOutline,
  };

  /** Tarjeta resaltada en el lienzo. */
  readonly selectedId = signal<string | null>(null);
  /** Tarjeta con el panel de propiedades abierto. */
  readonly editingId = signal<string | null>(null);
  readonly newWidget = signal<BoardWidget | null>(null);
  readonly editing = computed(() => this.newWidget() ?? this.widgets().find(widget => widget.id === this.editingId()) ?? null);
  readonly placement = signal<PanelPlacement>({ side: 'right', x: 0, y: 0 });

  readonly nameDraft = linkedSignal(() => this.board()?.name ?? '');
  readonly nameError = signal('');

  constructor() {
    effect(() => {
      this.sessions.session();
      this.store.ensureLoaded();
    });
    // El panel de propiedades se muestra en la capa superior en cuanto aparece.
    effect(() => {
      const panel = this.inspectorPanel()?.nativeElement;
      if (panel && !panel.matches(':popover-open')) panel.showPopover();
    });
    // El historial pertenece a un tablero: se vacía al cambiar de tablero.
    effect(() => {
      this.boardId();
      this.history.clear();
    });
  }

  /** Guardia de salida: guarda lo pendiente y pregunta solo si el servidor lo rechazó. */
  async canLeave(): Promise<boolean> {
    if (await this.store.flush()) return true;
    return this.leaveDialog().ask({
      title: '¿Salir sin guardar?',
      message: 'Los últimos cambios no se pudieron guardar.',
      stay: 'Seguir editando',
      accept: 'Salir sin guardar',
      tone: 'danger',
    });
  }

  // --- Edición de visualizaciones -------------------------------------------------------------------------

  private commit(widgets: BoardWidget[]): void {
    const board = this.board();
    if (!board) return;
    this.history.record(board.widgets);
    this.store.setWidgets(board.id, widgets);
  }

  openCatalog(): void {
    this.catalogOpen.set(true);
  }

  toggleCatalog(): void {
    this.catalogOpen.update(open => !open);
  }

  /** Clic fuera del menú «Agregar» lo cierra. */
  @HostListener('document:pointerdown', ['$event'])
  closeCatalogOutside(event: PointerEvent): void {
    if (this.catalogOpen() && event.target instanceof Element && !event.target.closest('.add-menu')) this.catalogOpen.set(false);
  }

  /** Agrega un tipo debajo de todo (clic en el catálogo) o en el hueco donde se soltó sobre el lienzo. */
  addWidget(kind: WidgetKind, cell?: { x: number; y: number }): void {
    this.catalogOpen.set(false);
    if (this.full()) { this.notice.show(`Un tablero admite hasta ${maxBoardWidgets} visualizaciones.`); return; }
    const widget = { ...makeWidget(kind, metricsFor(kind)[0]), ...cell };
    if (kind === 'image') {
      // La imagen necesita una URL válida antes de guardarse (el backend la valida).
      this.selectedId.set(null);
      this.editingId.set(null);
      this.placement.set({ side: 'right', x: 0, y: 0 });
      this.newWidget.set(widget);
      return;
    }
    this.insert(widget);
  }

  dropWidget({ kind, x, y }: WidgetInsert): void {
    this.addWidget(kind, { x, y });
  }

  /** Sin posición, va debajo de todo; con ella, al hueco libre más cercano. Las demás no se mueven. */
  insert(widget: BoardWidget): void {
    this.newWidget.set(null);
    const widgets = this.widgets();
    this.commit(widget.x === undefined || widget.y === undefined
      ? withCells([...widgets, widget])
      : placeWidget(widgets, widget, { x: widget.x, y: widget.y }));
    this.selectedId.set(widget.id);
    requestAnimationFrame(() => {
      this.tile(widget.id)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      this.edit(widget.id);
    });
  }

  private tile(id: string): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${id}"]`);
  }

  /** Clic: solo resalta. Si el panel está abierto, pasa a editar esa tarjeta. */
  select(id: string): void {
    this.selectedId.set(id);
    if (this.editingId() && this.editingId() !== id && !this.newWidget()) this.editingId.set(id);
  }

  /** el lápiz, doble clic o Enter: abre el panel flotante del lado contrario a la tarjeta para no taparla. */
  edit(id: string): void {
    this.newWidget.set(null);
    this.selectedId.set(id);
    if (this.editingId() === id) return;
    const rect = this.tile(id)?.getBoundingClientRect();
    this.placement.set({ side: rect && rect.left + rect.width / 2 > innerWidth / 2 ? 'left' : 'right', x: 0, y: 0 });
    this.editingId.set(id);
  }

  closeInspector(): void {
    const id = this.editingId();
    this.newWidget.set(null);
    this.editingId.set(null);
    if (id) this.tile(id)?.focus();
  }

  /** Arrastra el panel flotante desde su cabecera (no desde sus botones). */
  dragPanel(event: PointerEvent): void {
    if (event.button !== 0 || !(event.target instanceof Element) || !event.target.closest('.inspector-head') || event.target.closest('button')) return;
    const panel = event.currentTarget as HTMLElement;
    if (matchMedia('(max-width: 720px)').matches) return;
    event.preventDefault();
    const start = this.placement();
    const bounds = panel.getBoundingClientRect();
    const limits = {
      minX: start.x - bounds.left + 8, maxX: start.x + innerWidth - bounds.right - 8,
      minY: start.y - bounds.top + 8, maxY: start.y + innerHeight - bounds.top - 48,
    };
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    const onMove = (move: PointerEvent) => this.placement.set({
      side: start.side,
      x: clamp(start.x + move.clientX - event.clientX, limits.minX, limits.maxX),
      y: clamp(start.y + move.clientY - event.clientY, limits.minY, limits.maxY),
    });
    const onEnd = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onEnd);
      removeEventListener('pointercancel', onEnd);
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onEnd);
    addEventListener('pointercancel', onEnd);
  }

  patch(widget: BoardWidget): void {
    // Una visualización nueva que deja de ser imagen ya es válida y se agrega.
    if (this.newWidget()) { this.insert(widget); return; }
    // El inspector no cambia la posición: se queda en su celda actual o, si el nuevo tamaño ya no cabe ahí, en el
    // hueco libre más cercano. Las demás no se mueven.
    const cell = placeAll(this.widgets()).get(widget.id);
    if (!cell) return;
    this.commit(placeWidget(this.widgets(), widget, { x: Math.min(cell.x, 12 - widget.width), y: cell.y }));
  }

  /** Mover o redimensionar en el lienzo: solo cambia esta tarjeta (un paso de historial por gesto). */
  place({ id, x, y, width, height }: WidgetPlace): void {
    const widget = this.widgets().find(item => item.id === id);
    if (widget) this.commit(placeWidget(this.widgets(), { ...widget, width, height }, { x, y }));
  }

  remove(id: string): void {
    this.commit(this.widgets().filter(widget => widget.id !== id));
    if (this.selectedId() === id) this.selectedId.set(null);
    if (this.editingId() === id) this.editingId.set(null);
    this.notice.show('Visualización quitada. Usa Deshacer para recuperarla.');
  }

  undo(): void {
    const board = this.board();
    const previous = board && this.history.undo(board.widgets);
    if (board && previous) this.store.setWidgets(board.id, previous);
  }

  redo(): void {
    const board = this.board();
    const next = board && this.history.redo(board.widgets);
    if (board && next) this.store.setWidgets(board.id, next);
  }

  /** Esc cierra, en orden, el menú «Agregar», el panel de propiedades y la selección. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (document.querySelector('dialog[open]')) return;
    if (this.catalogOpen()) this.catalogOpen.set(false);
    else if (this.editing()) this.closeInspector();
    else this.selectedId.set(null);
  }

  @HostListener('document:keydown', ['$event'])
  onShortcut(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || document.querySelector('dialog[open]')) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select')) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) { event.preventDefault(); this.undo(); }
    else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); this.redo(); }
  }

  // --- Nombre y publicación ---------------------------------------------------------------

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
      this.nameError.set(failure instanceof Error ? failure.message : 'No pudimos guardar el nombre.');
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
    this.notice.show(`Tablero publicado para ${recipient.replace(/^Todos/u, 'todos')}.`);
  }

  retrySave(): void {
    void this.store.flush();
  }
}
