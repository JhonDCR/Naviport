import { Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { BoardWidgetComponent } from './board-widget.component';
import type { BoardFilters } from './board-filters.component';
import type { Trip } from './board-data';
import { kindLabels, periodLabels, widgetLabel, type BoardWidget } from './board-layout';

export interface WidgetMove { id: string; to: number }

const moveKeys: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
const reorderMs = 160;

/**
 * Lienzo de un tablero: cuadrícula de 12 columnas con una tarjeta por visualización.
 * En lectura solo muestra datos; con `editable` permite seleccionar, reordenar (arrastre o Alt+flechas) y quitar.
 */
@Component({
  selector: 'app-board-grid',
  imports: [BoardWidgetComponent, WebSkeletonComponent],
  templateUrl: './board-grid.component.html',
  styleUrl: './board-grid.component.scss',
})
export class BoardGridComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly widgets = input.required<readonly BoardWidget[]>();
  /** `null` mientras se cargan los viajes. */
  readonly trips = input.required<readonly Trip[] | null>();
  readonly error = input('');
  readonly filters = input.required<BoardFilters>();
  readonly editable = input(false);
  readonly selected = input<string | null>(null);
  readonly selectWidget = output<string>();
  readonly removeWidget = output<string>();
  readonly moveWidget = output<WidgetMove>();
  readonly retry = output<void>();

  readonly label = widgetLabel;
  readonly kindLabels = kindLabels;
  readonly periodLabels = periodLabels;
  readonly dragging = signal<string | null>(null);
  readonly filteredTrips = computed(() => this.filters().apply(this.trips() ?? []));

  subtitle(widget: BoardWidget): string {
    return widget.kind === 'kpi' || widget.kind === 'image' ? '' : `${kindLabels[widget.kind]} · ${periodLabels[widget.period]}`;
  }

  onKeydown(event: KeyboardEvent, widget: BoardWidget, index: number): void {
    if (!this.editable() || event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectWidget.emit(widget.id);
    } else if (event.key === 'Delete') {
      event.preventDefault();
      this.removeWidget.emit(widget.id);
    } else if (event.altKey && moveKeys[event.key]) {
      event.preventDefault();
      this.move(widget.id, index + moveKeys[event.key]);
    }
  }

  onDragStart(event: DragEvent, id: string): void {
    if (!this.editable()) return;
    event.dataTransfer?.setData('text/plain', id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    this.dragging.set(id);
  }

  onDragOver(event: DragEvent): void {
    if (this.dragging()) event.preventDefault();
  }

  onDrop(event: DragEvent, index: number): void {
    const id = this.dragging();
    this.dragging.set(null);
    if (!id) return;
    event.preventDefault();
    this.move(id, index);
  }

  private move(id: string, to: number): void {
    const from = this.widgets().findIndex(widget => widget.id === id);
    if (from < 0 || to < 0 || to >= this.widgets().length || to === from) return;
    this.animateReorder();
    this.moveWidget.emit({ id, to });
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLElement>(`[data-widget="${id}"]`)?.focus());
  }

  /** Transición FLIP corta al reordenar; se omite con movimiento reducido. */
  private animateReorder(): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tiles = Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-widget]'));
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
