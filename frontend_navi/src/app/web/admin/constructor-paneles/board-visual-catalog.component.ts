import { Component, ElementRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { kindDescriptions, kindLabels, kindsByCategory, visualCategories, type VisualCategory, type WidgetKind } from '../../shared/paneles/board-layout';
import { boardDataFields } from './board-data-catalog';

export type LocalKind = 'text' | 'filter';
type CatalogKind = WidgetKind | LocalKind;

const normalizeText = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();

@Component({
  selector: 'app-board-visual-catalog',
  templateUrl: './board-visual-catalog.component.html',
  styleUrl: './board-visual-catalog.component.scss',
})
export class BoardVisualCatalogComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('catalog');
  readonly choose = output<WidgetKind>();
  readonly chooseLocal = output<LocalKind>();
  readonly dataFields = boardDataFields;
  readonly kindLabels = { ...kindLabels, text: 'Texto', filter: 'Filtro' };
  readonly kindDescriptions = { ...kindDescriptions, text: 'Escribe un título, subtítulo o nota.', filter: 'Filtra el tablero por fecha, ruta y estado.' };
  readonly categoryTabs = (Object.keys(visualCategories) as VisualCategory[]).map(key => ({ key, label: visualCategories[key] }));
  readonly catalogKinds = Object.keys(kindLabels) as WidgetKind[];
  readonly miniatures: Record<CatalogKind, string> = {
    text: 'M6 4h24m-12 0v19m-7 0h14m4-10h12m-12 5h12m-12 5h8',
    filter: 'M5 4h38L28 17v9l-8-4v-5z',
    kpi: 'M3 3h42v25H3z M9 10h12m-12 10h19m6 0l3-4 3 4',
    line: 'M3 4v21h42M6 21l9-8 9 4 9-10 10 3',
    area: 'M4 26V20l10-7 8 3 11-10 10 4v16z',
    bar: 'M4 26h40 M8 26V15h7v11m6 0V10h7v16m6 0V5h7v21',
    stacked: 'M6 26V11h8v15z M20 26V7h8v19z M34 26V3h8v23z M6 18h8m6-3h8m6-4h8',
    stackedHorizontal: 'M5 4h27v5H5z M5 13h37v5H5z M5 22h30v5H5z M16 4v5m4 4v5m-3 4v5',
    stackedArea: 'M4 26v-8l11-6 8 3 11-9 10 3v17z M4 22l12-4 8 2 10-6 10 2',
    dual: 'M4 26h40 M8 26V15h7v11m6 0V11h7v15m6 0V16h7v10 M8 8l15-3 15 5',
    donut: 'M35 15a11 11 0 1 0-22 0 11 11 0 1 0 22 0 M29 15a5 5 0 1 0-10 0 5 5 0 1 0 10 0 M24 4v6m11 5h-6',
    pie: 'M35 15a11 11 0 1 0-22 0 11 11 0 1 0 22 0 M24 4v11h11m-11 0-7 8',
    rose: 'M24 15V3a12 12 0 0 1 9 4l-9 8h15a15 15 0 0 1-9 13l-6-13-6 10a12 12 0 0 1-4-18z',
    radar: 'M24 3l15 8-6 16H15L9 11z M24 3v24m-15-16 24 16m6-16L15 27 M24 8l8 6-7 8-8-1-4-8z',
    funnel: 'M5 4h38l-7 7H12z M14 14h20l-5 6H19z M20 23h8l-4 5z',
    heatmap: 'M7 4h34v22H7z M18 4v22m11-22v22M7 12h34M7 19h34 M9 6h7m15 8h7m-18 7h7',
    gauge: 'M7 24a17 17 0 0 1 34 0 M11 16l3 2m10-12v5m13 5-3 2m-10 6 7-11',
    scatter: 'M4 4v22h40 M11 19h2m5 2h2m2-6h2m4 2h2m-4-7h2m7 3h2m2-7h2',
    gantt: 'M4 5h40m-40 7h40M4 19h40M4 26h40 M10 8h15m-8 7h20m-10 7h13',
    table: 'M5 4h38v23H5z m0 7h38m-38 8h38M17 4v23m13-23v23',
    map: 'M5 24V7l12-4 13 5 13-4v18l-13 5-13-5z M17 3v19m13-14v19 M10 15l11-4 13 9',
    image: 'M4 4h40v22H4z M6 24l12-12 7 7 6-6 11 11',
  };
  readonly catalogSearch = signal('');
  readonly catalogCategory = signal<VisualCategory>('all');
  readonly selectedKind = signal<CatalogKind | null>(null);
  readonly filteredKinds = computed(() => {
    const query = normalizeText(this.catalogSearch());
    const kinds: CatalogKind[] = [...kindsByCategory[this.catalogCategory()]];
    if (this.catalogCategory() === 'all') kinds.push('filter', 'text');
    return kinds.filter(kind => normalizeText(this.kindLabels[kind] + ' ' + this.kindDescriptions[kind]).includes(query));
  });

  addWidget(kind: CatalogKind): void {
    this.closeCatalog();
    if (kind === 'text' || kind === 'filter') this.chooseLocal.emit(kind);
    else this.choose.emit(kind);
  }

  setCategory(category: VisualCategory): void {
    this.catalogCategory.set(category);
    this.selectedKind.set(kindsByCategory[category][0] ?? null);
  }

  searchCatalog(value: string): void {
    this.catalogSearch.set(value);
    const filtered = this.filteredKinds();
    const selected = this.selectedKind();
    if (!selected || !filtered.includes(selected)) this.selectedKind.set(filtered[0] ?? null);
  }

  openCatalog(): void {
    this.dialog().nativeElement.showModal();
    this.catalogCategory.set('all');
    this.catalogSearch.set('');
    this.selectedKind.set(this.catalogKinds[0] ?? null);
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLInputElement>('.catalog-search')?.focus());
  }

  closeCatalog(): void {
    this.dialog().nativeElement.close();
  }

  catalogKeydown(event: KeyboardEvent): void {

    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeCatalog();
      return;
    }
    if (event.key === 'Enter' && (event.target as HTMLElement).matches('.catalog-search')) {
      const current = this.filteredKinds();
      const currentSelection = this.selectedKind();
      const selected = currentSelection && current.includes(currentSelection) ? currentSelection : current[0];
      if (selected) {
        event.preventDefault();
        this.addWidget(selected);
      }
      return;
    }
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && (event.target as HTMLElement).matches('[role="tab"]')) {
      const index = this.categoryTabs.findIndex(tab => tab.key === this.catalogCategory());
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const next = this.categoryTabs[(index + direction + this.categoryTabs.length) % this.categoryTabs.length];
      event.preventDefault();
      this.setCategory(next.key);
      requestAnimationFrame(() => this.host.nativeElement
        .querySelector<HTMLButtonElement>(`[role="tab"][aria-selected="true"]`)?.focus());
      return;
    }
    if ((event.target as HTMLElement).matches('[role="tab"]')) return;
    if (event.key === 'ArrowDown' && (event.target as HTMLElement).matches('.catalog-search')) {
      const selected = this.filteredKinds()[0];
      if (selected) {
        event.preventDefault();
        this.selectedKind.set(selected);
        requestAnimationFrame(() => this.host.nativeElement
          .querySelector<HTMLButtonElement>(`[data-catalog-visual="${selected}"]`)?.focus());
      }
      return;
    }
    if (!(event.target as HTMLElement).matches('[data-catalog-visual]')) return;
    const columns = getComputedStyle(this.host.nativeElement.querySelector('.catalog-items')!).gridTemplateColumns.split(' ').length;
    const offsets: Record<string, number> = {
      ArrowRight: 1, ArrowDown: columns, ArrowLeft: -1, ArrowUp: -columns,
    };
    const offset = offsets[event.key];
    if (offset === undefined) return;
    const current = this.filteredKinds();
    if (!current.length) return;
    event.preventDefault();
    const selected = this.selectedKind();
    const currentIndex = selected ? current.indexOf(selected) : -1;
    const index = Math.max(0, Math.min(current.length - 1, Math.max(currentIndex, 0) + offset));
    const next = current[index];
    this.selectedKind.set(next);
    requestAnimationFrame(() => this.host.nativeElement
      .querySelector<HTMLButtonElement>(`[data-catalog-visual="${next}"]`)?.focus());
  }
}
