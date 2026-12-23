import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChildren } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { createOutline, lockClosedOutline, lockOpenOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { tableroPdf } from '../documentos/tablero-pdf';
import { downloadFile } from '../ui/download-file';
import { escapeIsTaken } from '../ui/escape';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { BoardAppearance } from './board-appearance';
import type { Trip } from './board-data';
import type { BoardFilters, BoardSelection } from './board-filters.component';
import {
  heightLabels, heightSlots, kindLabels, nearestHeight, nearestWidth, periodLabels, slotsHeight, stepSize, widgetKinds, widgetLabel, widths,
  type BoardWidget, type WidgetKind,
} from './board-layout';
import { BoardLocks } from './board-locks';
import { BoardWidgetComponent } from './board-widget.component';
import { contentRows, gridColumns, isFree, nearestFree, obstacles, placeAll, rowsBelow, type Cell } from './board-placement';

/** Posición y tamaño finales de una tarjeta tras moverla o redimensionarla. */
export type WidgetPlace = Pick<BoardWidget, 'id' | 'width' | 'height'> & Cell;
export interface WidgetInsert extends Cell { kind: WidgetKind }
/** Borde o esquina desde el que se arrastra: n/s cambian el alto, e/w el ancho y las esquinas ambos. */
export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const resizeEdges: readonly ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

/** Tipo MIME con el que el catálogo arrastra un tipo de visualización hasta el lienzo. */
export const visualDragType = 'application/x-naviport-visual';
const isVisualDrag = (event: DragEvent) => !!event.dataTransfer?.types.includes(visualDragType);

const moveKeys: Record<string, Cell> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
const resizeKeys: Record<string, ['width' | 'height', 1 | -1]> = {
  ArrowLeft: ['width', -1], ArrowRight: ['width', 1], ArrowUp: ['height', -1], ArrowDown: ['height', 1],
};
/** Desde dónde se agarra una tarjeta para moverla: su título. */
const grabZone = '.tile-head';
/** Distancia mínima antes de considerar un arrastre (por debajo es un clic). */
const dragThresholdPx = 4;
/** Franja junto al borde de la ventana que desplaza la página mientras se mueve una tarjeta. */
const autoScrollEdgePx = 72;
const autoScrollStepPx = 14;
const settleMs = 160;
/** Filas vacías bajo el contenido en el editor, para poder soltar debajo. */
const spareRows = 8;
/** Por debajo de este ancho el lienzo apila las tarjetas por orden de lectura y no se editan posiciones. */
const fixedLayoutMinPx = 900;
/** Tamaño de referencia del destino al arrastrar un tipo nuevo desde el catálogo. */
const dropSize = { width: 6, height: 'normal' } as const satisfies Pick<BoardWidget, 'width' | 'height'>;

/**
 * Lienzo de un tablero: cuadrícula de 12 columnas donde cada tarjeta ocupa la posición que se le dio.
 * Nada se compacta ni se reacomoda solo: mover o redimensionar solo cambia la tarjeta tocada, que se ajusta al hueco
 * libre más cercano si choca con otra. En lectura solo muestra datos. Con `editable`:
 * - clic selecciona; el lápiz, doble clic o Enter abren la edición; Supr quita;
 * - se mueve agarrando el título (una sombra marca dónde quedará) o con Alt + flechas, celda a celda;
 * - se redimensiona con las asas de borde y esquina o Alt + Mayús + flechas;
 * - el candado bloquea una tarjeta: no se mueve ni cambia de tamaño;
 * - acepta tipos nuevos arrastrados desde el catálogo, en el hueco donde se suelten.
 */
@Component({
  selector: 'app-board-grid',
  imports: [BoardWidgetComponent, IonIcon, WebSkeletonComponent],
  templateUrl: './board-grid.component.html',
  styleUrl: './board-grid.component.scss',
  host: { '[class.is-square]': 'appearance.square()', '(document:keydown.escape)': 'onEscape($event)' },
})
export class BoardGridComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly session = inject(WebSessionService);
  private readonly rendered = viewChildren(BoardWidgetComponent);
  protected readonly appearance = inject(BoardAppearance);
  protected readonly locks = inject(BoardLocks);
  readonly widgets = input.required<readonly BoardWidget[]>();
  /** `null` mientras se cargan los viajes. */
  readonly trips = input.required<readonly Trip[] | null>();
  readonly error = input('');
  readonly filters = input.required<BoardFilters>();
  readonly editable = input(false);
  readonly selected = input<string | null>(null);
  readonly selectWidget = output<string>();
  readonly editWidget = output<string>();
  readonly removeWidget = output<string>();
  readonly placeWidget = output<WidgetPlace>();
  readonly insertWidget = output<WidgetInsert>();
  readonly retry = output<void>();

  readonly label = widgetLabel;
  readonly heightLabels = heightLabels;
  readonly heightSlots = heightSlots;
  readonly resizeEdges = resizeEdges;
  readonly icons = { edit: createOutline, locked: lockClosedOutline, unlocked: lockOpenOutline };
  /** Destino provisional mientras se mueve, redimensiona o suelta un tipo nuevo; se guarda al soltar. */
  readonly target = signal<(WidgetPlace & { mode: 'move' | 'resize' | 'insert' }) | null>(null);
  readonly cells = computed(() => placeAll(this.widgets()));
  /** Orden de lectura (por filas): lo usan los lectores de pantalla y la vista apilada de pantallas estrechas. */
  readonly ordered = computed(() => {
    const cells = this.cells();
    return [...this.widgets()].sort((a, b) => {
      const ca = cells.get(a.id) ?? { x: 0, y: 0 };
      const cb = cells.get(b.id) ?? { x: 0, y: 0 };
      return ca.y - cb.y || ca.x - cb.x;
    });
  });
  readonly rows = computed(() => {
    const target = this.target();
    const bottom = Math.max(contentRows(this.widgets(), this.cells()), target ? target.y + heightSlots[target.height] : 0);
    return this.editable() ? bottom + spareRows : bottom;
  });
  private readonly baseTrips = computed(() => this.filters().applyBase(this.trips() ?? []));
  private readonly filteredTrips = computed(() => this.filters().applySelection(this.baseTrips()));

  /** La visualización donde se eligió algo conserva sus datos completos; las demás se filtran. */
  tripsFor(widget: BoardWidget): readonly Trip[] {
    const selection = this.filters().selection();
    return selection?.source === widget.id && !selection.narrowed ? this.baseTrips() : this.filteredTrips();
  }

  /** El tablero como documento, con los filtros aplicados: no es una captura de la pantalla. */
  async downloadPdf(name: string): Promise<void> {
    const rendered = new Map(this.rendered().map(item => [item.widget().id, item]));
    downloadFile(await tableroPdf({
      nombre: name, filtros: this.filters().describe(), viajes: this.filteredTrips().length,
      autor: this.session.session()?.usuario.nombre ?? '',
      bloques: this.ordered().flatMap(widget => rendered.get(widget.id)?.documentBlock() ?? []),
    }));
  }

  selectionOf(widget: BoardWidget): BoardSelection | null {
    const selection = this.filters().selection();
    return selection?.source === widget.id ? selection : null;
  }

  /** Esc quita la selección, salvo que haya algo abierto encima o se esté escribiendo. */
  onEscape(event: Event): void {
    if (this.filters().selection() && !escapeIsTaken(event)) this.filters().selection.set(null);
  }

  subtitle(widget: BoardWidget): string {
    return widget.kind === 'kpi' || widget.kind === 'image' ? '' : `${kindLabels[widget.kind]} · ${periodLabels[widget.period]}`;
  }

  /** Posición y tamaño que se dibujan: los provisionales durante un redimensionado; si no, los guardados. */
  place(widget: BoardWidget): WidgetPlace {
    const target = this.target();
    if (target?.mode === 'resize' && target.id === widget.id) return target;
    const cell = this.cells().get(widget.id) ?? { x: 0, y: 0 };
    return { id: widget.id, width: widget.width, height: widget.height, ...cell };
  }

  onKeydown(event: KeyboardEvent, widget: BoardWidget): void {
    if (!this.editable() || event.target !== event.currentTarget) return;
    const locked = this.locks.has(widget.id);
    const current = this.place(widget);
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.editWidget.emit(widget.id);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      this.removeWidget.emit(widget.id);
    } else if (event.altKey && event.shiftKey && resizeKeys[event.key] && !locked) {
      event.preventDefault();
      const [axis, delta] = resizeKeys[event.key];
      const size = stepSize(widget, axis, delta);
      const next = { ...current, ...size, x: Math.min(current.x, gridColumns - size.width) };
      if (isFree(obstacles(this.widgets(), this.cells(), widget.id), size, next)) this.emitPlace(next, widget);
    } else if (event.altKey && moveKeys[event.key] && !locked) {
      event.preventDefault();
      this.step(widget, current, moveKeys[event.key]);
    }
  }

  /** Alt + flechas: una celda en esa dirección, saltando las ocupadas. */
  private step(widget: BoardWidget, current: WidgetPlace, { x: dx, y: dy }: Cell): void {
    const placed = obstacles(this.widgets(), this.cells(), widget.id);
    for (let distance = 1; distance <= 64; distance += 1) {
      const cell = { x: current.x + dx * distance, y: current.y + dy * distance };
      if (cell.x < 0 || cell.y < 0 || cell.x + widget.width > gridColumns) return;
      if (isFree(placed, widget, cell)) {
        this.emitPlace({ ...current, ...cell }, widget);
        requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${widget.id}"]`)?.focus());
        return;
      }
    }
  }

  // --- Medidas de la cuadrícula ------------------------------------------------------------------------------

  /** Medidas en píxeles de columnas y filas; `null` si el lienzo está apilado (pantallas estrechas). */
  private metrics(grid: HTMLElement) {
    if (grid.clientWidth < fixedLayoutMinPx) return null;
    const style = getComputedStyle(grid);
    const gap = parseFloat(style.columnGap) || 0;
    const rowGap = parseFloat(style.rowGap) || 0;
    // Alto real de una fila, ya resuelto en píxeles (`--slot` es una expresión `calc()` sin resolver).
    const slot = parseFloat(style.gridTemplateRows) || parseFloat(style.gridAutoRows);
    if (!slot) return null;
    return { gap, rowGap, slot, pitchX: (grid.clientWidth - gap * (gridColumns - 1)) / gridColumns + gap, pitchY: slot + rowGap };
  }

  /** Celda bajo un punto de la ventana. */
  private cellAt(grid: HTMLElement, left: number, top: number, metrics: { pitchX: number; pitchY: number }): Cell {
    const box = grid.getBoundingClientRect();
    return { x: Math.round((left - box.left) / metrics.pitchX), y: Math.round((top - box.top) / metrics.pitchY) };
  }

  // --- Mover con el puntero ----------------------------------------------------------------------------------

  /**
   * Agarrar el título: pasado un umbral la tarjeta sigue al puntero y una sombra marca el hueco libre más cercano.
   * Al soltar se ubica ahí (un paso de deshacer); las demás no se mueven.
   */
  startMove(event: PointerEvent, widget: BoardWidget): void {
    if (!this.editable() || event.button !== 0 || !(event.target instanceof Element) || !event.target.closest(grabZone)) return;
    if (this.locks.has(widget.id)) return;
    const tile = event.currentTarget as HTMLElement;
    const grid = tile.parentElement;
    const metrics = grid && this.metrics(grid);
    if (!grid || !metrics) return;
    const start = tile.getBoundingClientRect();
    const origin = { x: event.clientX, y: event.clientY };
    const pointer = { ...origin };
    const scroller = this.scrollParent(grid);
    const scrollStart = scroller?.scrollTop ?? 0;
    const placed = obstacles(this.widgets(), this.cells(), widget.id);
    // Como mucho justo debajo del contenido: el lienzo no crece sin fin mientras se arrastra hacia abajo.
    const lastRow = rowsBelow(placed);
    // Barra fija sobre el lienzo (ver `scroll-margin-top`): el borde superior útil empieza debajo de ella.
    const topInset = parseFloat(getComputedStyle(tile).scrollMarginTop) || 0;
    let dragging = false;
    let frame = 0;

    const update = () => {
      const scrolled = (scroller?.scrollTop ?? 0) - scrollStart;
      const dx = pointer.x - origin.x;
      const dy = pointer.y - origin.y + scrolled;
      tile.style.translate = `${dx}px ${dy}px`;
      const wanted = this.cellAt(grid, start.left + dx, start.top + dy - scrolled, metrics);
      wanted.y = Math.min(wanted.y, lastRow);
      const cell = nearestFree(placed, widget.width, heightSlots[widget.height], wanted);
      const current = this.target();
      if (current?.x !== cell.x || current.y !== cell.y) {
        this.target.set({ id: widget.id, width: widget.width, height: widget.height, ...cell, mode: 'move' });
      }
    };
    // Desplazamiento continuo mientras el puntero está cerca del borde superior o inferior.
    const autoScroll = () => {
      const view = scroller?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
      const delta = pointer.y < view.top + topInset + autoScrollEdgePx ? -autoScrollStepPx : pointer.y > view.bottom - autoScrollEdgePx ? autoScrollStepPx : 0;
      if (delta && scroller) {
        scroller.scrollTop += delta;
        update();
      }
      frame = requestAnimationFrame(autoScroll);
    };
    const onMove = (move: PointerEvent) => {
      pointer.x = move.clientX;
      pointer.y = move.clientY;
      if (!dragging) {
        if (Math.hypot(pointer.x - origin.x, pointer.y - origin.y) < dragThresholdPx) return;
        dragging = true;
        tile.classList.add('is-moving');
        this.selectWidget.emit(widget.id);
        frame = requestAnimationFrame(autoScroll);
      }
      move.preventDefault();
      update();
    };
    const onEnd = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onEnd);
      removeEventListener('pointercancel', onEnd);
      cancelAnimationFrame(frame);
      if (!dragging) return;
      const result = this.target();
      this.target.set(null);
      tile.classList.remove('is-moving');
      const before = tile.getBoundingClientRect();
      if (result) this.emitPlace(result, widget);
      // Cuando la tarjeta ya ocupa su celda, se desliza desde donde se soltó hasta ella.
      afterNextRender({ write: () => {
        tile.style.translate = '';
        this.settle(tile, before);
      } }, { injector: this.injector });
    };
    addEventListener('pointermove', onMove);
    addEventListener('pointerup', onEnd);
    addEventListener('pointercancel', onEnd);
  }

  /** El contenedor que desplaza el lienzo (el de Ionic o el documento). */
  private scrollParent(element: HTMLElement): HTMLElement | null {
    for (let node = element.parentElement; node; node = node.parentElement) {
      const overflow = getComputedStyle(node).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node;
    }
    const content = element.closest('ion-content');
    return content?.shadowRoot?.querySelector<HTMLElement>('.inner-scroll') ?? document.scrollingElement as HTMLElement | null;
  }

  // --- Soltar tipos desde el catálogo -----------------------------------------------------------------------

  onGridDragOver(event: DragEvent): void {
    if (!this.editable() || !isVisualDrag(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    const grid = event.currentTarget as HTMLElement;
    const metrics = this.metrics(grid);
    const placed = obstacles(this.widgets(), this.cells(), '');
    const wanted = metrics
      ? this.cellAt(grid, event.clientX - metrics.pitchX * dropSize.width / 2, event.clientY - metrics.pitchY, metrics)
      : { x: 0, y: rowsBelow(placed) };
    wanted.y = Math.min(wanted.y, rowsBelow(placed));
    const cell = nearestFree(placed, dropSize.width, heightSlots[dropSize.height], wanted);
    const current = this.target();
    if (current?.x !== cell.x || current.y !== cell.y) this.target.set({ id: '', ...dropSize, ...cell, mode: 'insert' });
  }

  onGridDragLeave(event: DragEvent): void {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !this.host.nativeElement.contains(next)) this.target.set(null);
  }

  onGridDrop(event: DragEvent): void {
    const target = this.target();
    this.target.set(null);
    const kind = event.dataTransfer?.getData(visualDragType);
    if (!this.editable() || !kind) return;
    event.preventDefault();
    const known = widgetKinds.find(item => item === kind);
    if (known) this.insertWidget.emit({ kind: known, x: target?.x ?? 0, y: target?.y ?? contentRows(this.widgets(), this.cells()) });
  }

  // --- Redimensionar -----------------------------------------------------------------------------------------

  /**
   * Arrastre desde cualquier borde o esquina con vista previa en vivo. El borde opuesto queda fijo; el ancho se ajusta
   * a 2, 3, 4, 6, 8 o 12 columnas y el alto a tres niveles. Si el nuevo tamaño chocaría con otra tarjeta, se detiene
   * en el último que cabía. Se guarda una sola vez al soltar.
   */
  startResize(event: PointerEvent, widget: BoardWidget, edge: ResizeEdge): void {
    if (!this.editable() || event.button !== 0 || this.locks.has(widget.id)) return;
    const handle = event.currentTarget as HTMLElement;
    const grid = handle.closest<HTMLElement>('[data-widget]')?.parentElement;
    const metrics = grid && this.metrics(grid);
    if (!metrics) return;
    event.preventDefault();
    event.stopPropagation();
    const start = this.place(widget);
    const startWidth = start.width * metrics.pitchX - metrics.gap;
    const startHeight = slotsHeight(heightSlots[start.height], metrics.slot, metrics.rowGap);
    const placed = obstacles(this.widgets(), this.cells(), widget.id);
    const sx = edge.includes('e') ? 1 : edge.includes('w') ? -1 : 0;
    const sy = edge.includes('s') ? 1 : edge.includes('n') ? -1 : 0;
    const { clientX: x0, clientY: y0 } = event;
    handle.setPointerCapture(event.pointerId);
    this.selectWidget.emit(widget.id);
    this.target.set({ ...start, mode: 'resize' });

    const onMove = (move: PointerEvent) => {
      let { x, y, width, height } = start;
      if (sx) {
        // El borde opuesto no se mueve: hacia la izquierda, la columna inicial retrocede lo que crece el ancho.
        const room = sx > 0 ? gridColumns - start.x : start.x + start.width;
        width = nearestWidth((startWidth + sx * (move.clientX - x0) + metrics.gap) / metrics.pitchX);
        width = widths.filter(size => size <= room).reduce((best, size) => Math.abs(size - width) < Math.abs(best - width) ? size : best, widths[0]);
        if (sx < 0) x = start.x + start.width - width;
      }
      if (sy) {
        height = nearestHeight(startHeight + sy * (move.clientY - y0), metrics.slot, metrics.rowGap);
        if (sy < 0) y = Math.max(0, start.y + heightSlots[start.height] - heightSlots[height]);
      }
      if (isFree(placed, { width, height }, { x, y })) this.target.set({ id: widget.id, x, y, width, height, mode: 'resize' });
    };
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      const result = this.target();
      this.target.set(null);
      if (result) this.emitPlace(result, widget);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  private emitPlace({ id, x, y, width, height }: WidgetPlace, widget: BoardWidget): void {
    const cell = this.cells().get(widget.id);
    if (x !== cell?.x || y !== cell.y || width !== widget.width || height !== widget.height) this.placeWidget.emit({ id, x, y, width, height });
  }

  /** Transición corta desde la posición en que se soltó hasta la celda final; se omite con movimiento reducido. */
  private settle(tile: HTMLElement, before: DOMRect): void {
    if (!tile.isConnected || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const after = tile.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (dx || dy) tile.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: settleMs, easing: 'cubic-bezier(.2, .7, .3, 1)' });
  }
}
