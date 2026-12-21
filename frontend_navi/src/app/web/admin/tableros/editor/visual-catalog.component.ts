import { Component, ElementRef, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline, searchOutline } from 'ionicons/icons';
import { visualDragType } from '../../../shared/paneles/board-grid.component';
import { kindsIn, visualCatalog, visualCategories, type VisualCategory, type WidgetKind } from '../../../shared/paneles/board-layout';

const normalizeText = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();

/**
 * Menú flotante para agregar visualizaciones: buscador, categorías y cuadrícula de tipos.
 * Clic o Enter agrega al final; arrastrar una ficha hasta el lienzo la inserta donde se suelte
 * (mientras se arrastra, el menú se vuelve transparente para no tapar el destino).
 */
@Component({
  selector: 'app-visual-catalog',
  templateUrl: './visual-catalog.component.html',
  styleUrl: './visual-catalog.component.scss',
  imports: [IonIcon],
  host: { '[class.is-dragging]': 'dragging()' },
})
export class VisualCatalogComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Se alcanzó el máximo de visualizaciones: el catálogo queda en solo lectura. */
  readonly full = input(false);
  readonly choose = output<WidgetKind>();
  readonly closed = output<void>();
  readonly visuals = visualCatalog;
  readonly icons = { close: closeOutline, search: searchOutline };
  readonly categories = (Object.keys(visualCategories) as VisualCategory[]).map(key => ({ key, label: visualCategories[key] }));
  readonly category = signal<VisualCategory>('all');
  readonly query = signal('');
  readonly dragging = signal(false);
  readonly kinds = computed(() => {
    const query = normalizeText(this.query());
    return kindsIn(query ? 'all' : this.category())
      .filter(kind => normalizeText(`${visualCatalog[kind].label} ${visualCatalog[kind].description}`).includes(query));
  });

  constructor() {
    // El menú se crea al abrirse: el foco va directo al buscador.
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>('.catalog-search')?.focus());
  }

  add(kind: WidgetKind): void {
    if (!this.full()) this.choose.emit(kind);
  }

  onDragStart(event: DragEvent, kind: WidgetKind): void {
    if (this.full() || !event.dataTransfer) { event.preventDefault(); return; }
    event.dataTransfer.setData(visualDragType, kind);
    event.dataTransfer.setData('text/plain', visualCatalog[kind].label);
    event.dataTransfer.effectAllowed = 'copy';
    // Se aplica después de que el navegador tome la imagen de arrastre.
    requestAnimationFrame(() => this.dragging.set(true));
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const first = this.kinds()[0];
    if (event.key === 'Enter' && first) {
      event.preventDefault();
      this.add(first);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.items()[0]?.focus();
    }
  }

  /** Flechas para moverse por la cuadrícula; arriba desde la primera fila vuelve al buscador. */
  onItemKeydown(event: KeyboardEvent): void {
    const items = this.items();
    const list = this.host.nativeElement.querySelector('.catalog-items');
    const columns = list ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 1;
    const offsets: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const index = items.indexOf(event.target as HTMLButtonElement) + offset;
    if (index < 0) this.host.nativeElement.querySelector<HTMLInputElement>('.catalog-search')?.focus();
    else items[Math.min(index, items.length - 1)]?.focus();
  }

  private items(): HTMLButtonElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[data-catalog-visual]'));
  }
}
