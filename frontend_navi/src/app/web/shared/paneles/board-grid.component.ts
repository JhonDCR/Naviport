import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { BoardAppearance } from './board-appearance';
import { BoardWidgetComponent } from './board-widget.component';
import type { BoardFilters } from './board-filters.component';
import type { Trip } from './board-data';
import { IonIcon } from '@ionic/angular';
import { createOutline, reorderTwoOutline } from 'ionicons/icons';
import {
  heightLabels, heightRows, kindLabels, nearestHeight, nearestWidth, periodLabels, stepSize, widgetKinds, widgetLabel,
  type BoardWidget, type WidgetKind,
} from './board-layout';

export interface WidgetMove { id: string; to: number }
export interface WidgetInsert { kind: WidgetKind; index: number }
export type WidgetResize = Pick<BoardWidget, 'id' | 'width' | 'height'>;
type ResizeAxis = 'x' | 'y' | 'xy';

/** Tipo MIME con el que el catálogo arrastra un tipo de visualización hasta el lienzo. */
export const visualDragType = 'application/x-naviport-visual';
const isVisualDrag = (event: DragEvent) => !!event.dataTransfer?.types.includes(visualDragType);

/**
 * Nuevo orden al pasar la tarjeta `id` sobre `target`: antes de ella o, con `after`, después.
 * Devuelve el mismo arreglo si nada cambia.
 */
export function reorderIds(order: readonly string[], id: string, target: string | null, after: boolean): readonly string[] {
  if (target === id) return order;
  const rest = order.filter(item => item !== id);
  const at = target === null ? rest.length : rest.indexOf(target) + (after ? 1 : 0);
  const next = [...rest.slice(0, at), id, ...rest.slice(at)];
  return next.every((item, index) => item === order[index]) ? order : next;
}

const moveKeys: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
const resizeKeys: Record<string, ['width' | 'height', 1 | -1]> = {
  ArrowLeft: ['width', -1], ArrowRight: ['width', 1], ArrowUp: ['height', -1], ArrowDown: ['height', 1],
};
/** Desde dónde se agarra una tarjeta para moverla: su asa, su título o el texto de una etiqueta. */
const grabZone = '.tile-order, .tile-head, .board-text';
/** Distancia mínima antes de considerar un arrastre (por debajo es un clic). */
const dragThresholdPx = 4;
/** Franja junto al borde de la ventana que desplaza la página mientras se mueve una tarjeta. */
const autoScrollEdgePx = 72;
const autoScrollStepPx = 14;
const reorderMs = 160;
const columns = 12;

/**
 * Lienzo de un tablero: cuadrícula de 12 columnas donde el orden de las visualizaciones es su posición.
 * En lectura solo muestra datos. Con `editable`:
 * - clic selecciona; el lápiz, doble clic o Enter abren la edición; Supr quita;
 * - se mueve agarrando el asa o el título (la tarjeta sigue al puntero y las demás se reacomodan en vivo) o con Alt + flechas;
 * - se redimensiona con las asas de borde y esquina o Alt + Mayús + flechas (2–12 columnas y tres alturas);
 * - acepta tipos nuevos arrastrados desde el catálogo.
 */
@Component({
  selector: 'app-board-grid',
  imports: [BoardWidgetComponent, IonIcon, WebSkeletonComponent],
  templateUrl: './board-grid.component.html',
  styleUrl: './board-grid.component.scss',
  host: { '[class.is-square]': 'appearance.square()' },
})
export class BoardGridComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly appearance = inject(BoardAppearance);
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
  readonly moveWidget = output<WidgetMove>();
  readonly insertWidget = output<WidgetInsert>();
  readonly resizeWidget = output<WidgetResize>();
  readonly retry = output<void>();

  readonly label = widgetLabel;
  readonly heightLabels = heightLabels;
  readonly heightRows = heightRows;
  readonly icons = { edit: createOutline, handle: reorderTwoOutline };
  /** Posición de inserción de un tipo arrastrado desde el catálogo (`widgets.length` = al final). */
  readonly dropIndex = signal<number | null>(null);
  /** Tamaño provisional mientras se arrastra un asa; se guarda al soltar. */
  readonly resizing = signal<WidgetResize | null>(null);
  /** Tarjeta que se está moviendo y orden provisional del lienzo; se guarda al soltar. */
  readonly moving = signal<{ id: string; order: readonly string[] } | null>(null);
  readonly ordered = computed(() => {
    const moving = this.moving();
    if (!moving) return this.widgets();
    const byId = new Map(this.widgets().map(widget => [widget.id, widget]));
    return moving.order.map(id => byId.get(id)).filter(widget => widget !== undefined);
  });
  readonly filteredTrips = computed(() => this.filters().apply(this.trips() ?? []));

  subtitle(widget: BoardWidget): string {
    return widget.kind === 'kpi' || widget.kind === 'image' || widget.kind === 'text' ? '' : `${kindLabels[widget.kind]} · ${periodLabels[widget.period]}`;
  }

  /** Tamaño que se dibuja: el provisional durante un redimensionado; si no, el guardado. */
  size(widget: BoardWidget): WidgetResize {
    const preview = this.resizing();
    return preview?.id === widget.id ? preview : widget;
  }

  onKeydown(event: KeyboardEvent, widget: BoardWidget, index: number): void {
    if (!this.editable() || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.editWidget.emit(widget.id);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      this.removeWidget.emit(widget.id);
    } else if (event.altKey && event.shiftKey && resizeKeys[event.key]) {
      event.preventDefault();
      const [axis, delta] = resizeKeys[event.key];
      this.emitSize({ id: widget.id, ...stepSize(widget, axis, delta) }, widget);
    } else if (event.altKey && moveKeys[event.key]) {
      event.preventDefault();
      this.move(widget.id, index + moveKeys[event.key]);
    }
  }

  // --- Mover con el puntero ----------------------------------------------------------------------------------

  /**
   * Agarrar el asa o el título: pasado un umbral la tarjeta sigue al puntero, las demás se reacomodan en vivo y la
   * página se desplaza cerca de los bordes. Al soltar se guarda la nueva posición (un paso de deshacer).
   */
  startMove(event: PointerEvent, widget: BoardWidget): void {
    if (!this.editable() || event.button !== 0 || !(event.target instanceof Element) || !event.target.closest(grabZone)) return;
    const tile = event.currentTarget as HTMLElement;
    const grid = tile.parentElement;
    if (!grid) return;
    const start = tile.getBoundingClientRect();
    const grab = { x: event.clientX - start.left, y: event.clientY - start.top };
    const pointer = { x: event.clientX, y: event.clientY };
    const from = this.widgets().findIndex(item => item.id === widget.id);
    const scroller = this.scrollParent(grid);
    // Barra fija sobre el lienzo (ver `scroll-margin-top`): el borde superior útil empieza debajo de ella.
    const topInset = parseFloat(getComputedStyle(tile).scrollMarginTop) || 0;
    let frame = 0;

    // La tarjeta se dibuja donde está el puntero, se haya movido o no su hueco en la cuadrícula.
    const follow = () => {
      tile.style.translate = '';
      const slot = tile.getBoundingClientRect();
      tile.style.translate = `${pointer.x - grab.x - slot.left}px ${pointer.y - grab.y - slot.top}px`;
    };
    const retarget = () => {
      const current = this.moving();
      if (!current) return;
      const over = document.elementsFromPoint(pointer.x, pointer.y)
        .find((element): element is HTMLElement => element instanceof HTMLElement && grid.contains(element) && !!element.dataset['widget'] && element !== tile);
      let next = current.order;
      if (over) {
        const rect = over.getBoundingClientRect();
        next = reorderIds(current.order, widget.id, over.dataset['widget'] ?? null, pointer.x > rect.left + rect.width / 2);
      } else if (pointer.y > grid.getBoundingClientRect().bottom) {
        next = reorderIds(current.order, widget.id, null, true);
      }
      if (next === current.order) return;
      this.animateReorder(tile);
      this.moving.set({ id: widget.id, order: next });
      requestAnimationFrame(follow);
    };
    // Desplazamiento continuo mientras el puntero está cerca del borde superior o inferior.
    const autoScroll = () => {
      if (!this.moving()) return;
      const view = scroller?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
      const delta = pointer.y < view.top + topInset + autoScrollEdgePx ? -autoScrollStepPx : pointer.y > view.bottom - autoScrollEdgePx ? autoScrollStepPx : 0;
      if (delta && scroller) {
        scroller.scrollTop += delta;
        follow();
        retarget();
      }
      frame = requestAnimationFrame(autoScroll);
    };
    const onMove = (move: PointerEvent) => {
      pointer.x = move.clientX;
      pointer.y = move.clientY;
      if (!this.moving()) {
        if (Math.hypot(pointer.x - event.clientX, pointer.y - event.clientY) < dragThresholdPx) return;
        this.moving.set({ id: widget.id, order: this.widgets().map(item => item.id) });
        this.selectWidget.emit(widget.id);
        frame = requestAnimationFrame(autoScroll);
      }
      move.preventDefault();
      follow();
      retarget();
    };
    const onEnd = () => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onEnd);
      removeEventListener('pointercancel', onEnd);
      cancelAnimationFrame(frame);
      const result = this.moving();
      if (!result) return;
      const to = result.order.indexOf(widget.id);
      this.moving.set(null);
      // Vuelve suavemente de la posición del puntero a su hueco.
      const offset = tile.style.translate;
      tile.style.translate = '';
      if (offset && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        tile.animate([{ translate: offset }, { translate: '0 0' }], { duration: reorderMs, easing: 'ease-out' });
      }
      if (to !== from) this.moveWidget.emit({ id: widget.id, to });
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

  private move(id: string, to: number): void {
    const from = this.widgets().findIndex(widget => widget.id === id);
    if (from < 0 || to < 0 || to >= this.widgets().length || to === from) return;
    this.animateReorder();
    this.moveWidget.emit({ id, to });
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${id}"]`)?.focus());
  }

  // --- Soltar tipos desde el catálogo -----------------------------------------------------------------------

  /** Sobre una tarjeta, la mitad izquierda inserta antes y la derecha después. */
  onDragOver(event: DragEvent, index: number): void {
    if (!this.editable() || !isVisualDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    this.dropIndex.set(event.clientX > rect.left + rect.width / 2 ? index + 1 : index);
  }

  onDrop(event: DragEvent, index: number): void {
    const target = this.dropIndex() ?? index;
    this.dropIndex.set(null);
    const kind = event.dataTransfer?.getData(visualDragType);
    if (!this.editable() || !kind) return;
    event.preventDefault();
    event.stopPropagation();
    const known = widgetKinds.find(item => item === kind);
    if (known) this.insertWidget.emit({ kind: known, index: target });
  }

  /** Fuera de las tarjetas: debajo de la última va al final; en los huecos se conserva el último destino. */
  onGridDragOver(event: DragEvent): void {
    if (!this.editable() || !isVisualDrag(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    const last = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-widget]')).at(-1);
    if (!last || this.dropIndex() === null || event.clientY > last.getBoundingClientRect().bottom) this.dropIndex.set(this.widgets().length);
  }

  onGridDragLeave(event: DragEvent): void {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !this.host.nativeElement.contains(next)) this.dropIndex.set(null);
  }

  onGridDrop(event: DragEvent): void {
    this.onDrop(event, this.widgets().length);
  }

  // --- Redimensionar -----------------------------------------------------------------------------------------

  /**
   * Arrastre de un asa con vista previa en vivo: el ancho se ajusta a 2, 3, 4, 6, 8 o 12 columnas y el alto a los
   * tres niveles. Se guarda una sola vez al soltar (un solo paso de deshacer).
   */
  startResize(event: PointerEvent, widget: BoardWidget, axis: ResizeAxis): void {
    if (!this.editable() || event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    const tile = handle.closest<HTMLElement>('[data-widget]');
    const grid = tile?.parentElement;
    if (!tile || !grid) return;
    event.preventDefault();
    event.stopPropagation();
    const style = getComputedStyle(grid);
    const gap = parseFloat(style.columnGap) || 0;
    const pitch = (grid.clientWidth - gap * (columns - 1)) / columns + gap;
    const rowUnit = parseFloat(style.getPropertyValue('--row-unit'));
    const startWidth = tile.getBoundingClientRect().width;
    const startHeight = heightRows[widget.height] * rowUnit;
    const { clientX: x0, clientY: y0 } = event;
    handle.setPointerCapture(event.pointerId);
    this.selectWidget.emit(widget.id);
    this.resizing.set({ id: widget.id, width: widget.width, height: widget.height });

    const onMove = (move: PointerEvent) => this.resizing.set({
      id: widget.id,
      width: axis === 'y' ? widget.width : nearestWidth((startWidth + move.clientX - x0 + gap) / pitch),
      height: axis === 'x' || !rowUnit ? widget.height : nearestHeight(startHeight + move.clientY - y0, rowUnit),
    });
    const onEnd = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      const result = this.resizing();
      this.resizing.set(null);
      if (result) this.emitSize(result, widget);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  private emitSize(next: WidgetResize, current: BoardWidget): void {
    if (next.width !== current.width || next.height !== current.height) this.resizeWidget.emit(next);
  }

  /** Transición FLIP corta al reordenar (sin la tarjeta que sigue al puntero); se omite con movimiento reducido. */
  private animateReorder(skip?: HTMLElement): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tiles = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-widget]')).filter(tile => tile !== skip);
    const before = new Map(tiles.map(tile => [tile, tile.getBoundingClientRect()]));
    requestAnimationFrame(() => {
      for (const [tile, rect] of before) {
        if (!tile.isConnected) continue;
        const next = tile.getBoundingClientRect();
        const dx = rect.left - next.left;
        const dy = rect.top - next.top;
        if (dx || dy) tile.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: reorderMs, easing: 'ease-out' });
      }
    });
  }
}
