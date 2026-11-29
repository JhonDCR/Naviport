import { NgTemplateOutlet } from '@angular/common';
import { publishDraft, saveDrafts } from '../../shared/paneles/board-api';
import {
  Component, ElementRef, HostListener, TemplateRef, computed, inject, input, linkedSignal, signal, viewChild,
} from '@angular/core';
import {
  BoardLayout, BoardTemplate, BoardWidget, KpiVariant, VisualCategory, WidgetKind, WidgetMetric, WidgetPeriod,
  createBoard, defaultTargets, kindDescriptions, kindLabels, kindsByCategory, kpiVariantLabels, makeWidget,
  maxGroupMetrics, metricLabels, metricsFor, periodLabels, targetFor, templateLabels, visualCategories, widths,
} from '../../shared/paneles/board-layout';

type Action = 'new' | 'rename' | 'duplicate' | 'delete' | 'reset' | 'widget' | 'remove';
interface PendingAction {
  action: Action;
  name: string;
  template: BoardTemplate;
  widget: BoardWidget | null;
  newWidget: boolean;
}
interface ResizePreview {
  pointerId: number;
  widgetId: string;
  startX: number;
  startY: number;
  startWidth: BoardWidget['width'];
  startHeight: BoardWidget['height'];
  width: BoardWidget['width'];
  height: BoardWidget['height'];
  columnSize: number;
  rowStep: number;
}
const columns = 12;
const sizePresets = [
  { label: 'S', width: 3 }, { label: 'M', width: 4 }, { label: 'L', width: 6 }, { label: 'XL', width: 12 },
] as const;
const widgetHeights: BoardWidget['height'][] = ['compact', 'normal', 'tall'];
const maxBoardNameLength = 64;
const normalizeText = (value: string) =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();
const entries = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((key) => ({ key, label: labels[key] }));

@Component({
  selector: 'app-board-editor',
  imports: [NgTemplateOutlet],
  templateUrl: './board-editor.component.html',
  styleUrl: './board-editor.component.scss',
})
export class BoardEditorComponent {
  readonly sizePresets = sizePresets;
  readonly miniatures: Record<WidgetKind, string> = {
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
  };
  readonly token = input.required<string>();
  readonly initialLayout = input.required<BoardLayout>();
  readonly widgetTemplate = input.required<TemplateRef<{ $implicit: BoardWidget }>>();
  readonly filterTemplate = input.required<TemplateRef<unknown>>();
  readonly filtersOpen = signal(false);
  readonly presenting = signal(false);
  private readonly presentation = viewChild.required<ElementRef<HTMLElement>>('presentation');
  readonly layout = linkedSignal(() => this.initialLayout());
  readonly board = computed(() => this.layout().boards.find((item) => item.id === this.layout().active)!);
  readonly displayedWidgets = computed(() => {
    const widgets = this.board().widgets;
    const pending = this.pending();
    return pending?.newWidget && pending.widget ? [...widgets, pending.widget] : widgets;
  });
  readonly editing = linkedSignal(() => { this.token(); return false; });

  chooseSize(width: BoardWidget['width']): void {
    this.patchWidget({ width });
  }

  async present(): Promise<void> {
    if (this.editing()) return;
    try {
      await this.presentation().nativeElement.requestFullscreen();
    } catch {
      this.message.set('El navegador no permite la pantalla completa.');
    }
  }

  closePresentation(): void {
    if (document.fullscreenElement === this.presentation().nativeElement) void document.exitFullscreen();
  }

  syncPresentation(): void {
    this.presenting.set(document.fullscreenElement === this.presentation().nativeElement);
  }
  readonly dragged = signal('');
  readonly over = signal('');
  readonly resizing = signal<ResizePreview | null>(null);
  readonly message = signal('');
  readonly catalogOpen = signal(false);
  readonly catalogSearch = signal('');
  readonly catalogCategory = signal<VisualCategory>('all');
  readonly selectedKind = signal<WidgetKind | null>(null);
  readonly recipient = signal('*');
  readonly history = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly future = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly saving = signal(false);
  readonly filteredKinds = computed(() => {
    const query = normalizeText(this.catalogSearch());
    return kindsByCategory[this.catalogCategory()].filter(kind =>
      normalizeText(`${kindLabels[kind]} ${kindDescriptions[kind]}`).includes(query));
  });
  readonly pending = signal<PendingAction | null>(null);
  readonly metricLabels = metricLabels;
  readonly kindLabels = kindLabels;
  readonly kindDescriptions = kindDescriptions;
  readonly kpiVariantLabels = kpiVariantLabels;
  readonly catalogKinds = Object.keys(kindLabels) as WidgetKind[];
  readonly categoryTabs = entries(visualCategories);
  readonly kpiVariants = entries(kpiVariantLabels);
  readonly groupMetricOptions = metricsFor('kpi');
  readonly maxGroupMetrics = maxGroupMetrics;
  readonly targetFor = targetFor;
  readonly templates = entries(templateLabels);
  readonly periods = entries(periodLabels);
  readonly periodLabels = periodLabels;
  readonly maxBoardNameLength = maxBoardNameLength;
  private readonly grid = viewChild.required<ElementRef<HTMLElement>>('grid');
  readonly availableMetrics = computed(() => metricsFor(this.pending()?.widget?.kind ?? 'line'));
  readonly nameError = computed(() => {
    const form = this.pending();
    if (!form || !['new', 'duplicate', 'rename'].includes(form.action)) return '';
    const name = form.name.trim();
    if (!name) return 'Escribe un nombre para el tablero.';
    if (name.length > maxBoardNameLength) return `El nombre no puede superar ${maxBoardNameLength} caracteres.`;
    const duplicate = this.layout().boards.some((b) => (form.action !== 'rename' || b.id !== this.board().id)
      && b.name.toLocaleLowerCase('es') === name.toLocaleLowerCase('es'));
    return duplicate ? 'Ya tienes un tablero con ese nombre.' : '';
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private save(layout: BoardLayout): void {
    this.history.update(items => [...items.slice(-29), structuredClone(this.layout())]);
    this.future.set([]);
    this.layout.set(layout);
    this.message.set('Cambios sin guardar.');
  }

  private updateWidgets(widgets: BoardWidget[]): void {
    const current = this.layout();
    const before = new Map(Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('[data-widget]'),
      (element) => [element, element.getBoundingClientRect()] as const));
    this.save({ ...current, boards: current.boards.map((b) => b.id === current.active ? { ...b, widgets } : b) });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    requestAnimationFrame(() => {
      for (const [element, rect] of before) {
        if (!element.isConnected) continue;
        const next = element.getBoundingClientRect();
        const dx = rect.left - next.left;
        const dy = rect.top - next.top;
        if (dx || dy) element.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' });
      }
    });
  }

  selectBoard(id: string): void {
    if (this.layout().boards.some((board) => board.id === id)) this.save({ ...this.layout(), active: id });
  }

  toggleEdit(): void {
    this.editing.update(edit => !edit);
    this.catalogOpen.set(false);
    this.endDrag();
  }

  undo(): void {
    const previous = this.history().at(-1);
    if (!previous) return;
    this.future.update(items => [...items, this.layout()]);
    this.history.update(items => items.slice(0, -1));
    this.layout.set(previous);
    this.message.set('Cambios sin guardar.');
  }

  redo(): void {
    const next = this.future().at(-1);
    if (!next) return;
    this.history.update(items => [...items, this.layout()]);
    this.future.update(items => items.slice(0, -1));
    this.layout.set(next);
    this.message.set('Cambios sin guardar.');
  }

  saveDraft(): void {
    void this.persist();
  }

  publish(): void {
    const recipient = this.recipient().trim();
    if (recipient !== '*' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      this.message.set('Indica el correo del gerente o * para todos.'); return;
    }
    void this.persist(recipient);
  }

  private async persist(recipient?: string): Promise<void> {
    if (this.saving()) return;
    const layout = this.layout();
    const token = this.token();
    this.saving.set(true);
    try {
      await saveDrafts(token, layout);
      if (recipient) await publishDraft(token, layout.active, recipient);
      if (this.token() === token && this.layout() === layout) {
        this.message.set(recipient ? 'Panel publicado para Gerencia.' : 'Borrador guardado.');
      }
    } catch (error) {
      if (this.token() === token) this.message.set(error instanceof Error ? error.message : 'No se pudo guardar.');
    } finally {
      this.saving.set(false);
    }
  }

  duplicateWidget(widget: BoardWidget): void {
    this.updateWidgets([...this.board().widgets, { ...widget, id: crypto.randomUUID() }]);
  }

  addWidget(kind: WidgetKind): void {
    this.catalogOpen.set(false);
    this.open('widget', makeWidget(kind, metricsFor(kind)[0]), true);
  }

  open(action: Action, widget?: BoardWidget, newWidget = false): void {
    this.host.nativeElement.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu => menu.open = false);
    const board = this.board();
    const name = action === 'duplicate' ? `${board.name.slice(0, 55)} (copia)` : action === 'rename' ? board.name : '';
    this.pending.set({
      action, name, template: 'operation',
      widget: widget ? { ...widget } : action === 'widget' ? makeWidget('line', 'tonnes') : null,
      newWidget,
    });
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    requestAnimationFrame(() => (dialog.querySelector<HTMLElement>('[data-initial]') ?? dialog.querySelector<HTMLElement>('button'))?.focus());
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.pending.set(null);
  }

  patchForm(changes: Partial<PendingAction>): void {
    this.pending.update((form) => form && ({ ...form, ...changes }));
  }

  patchWidget(changes: Partial<BoardWidget>): void {
    const widget = this.pending()?.widget;
    if (widget) this.patchForm({ widget: { ...widget, ...changes } });
  }

  setKind(kind: WidgetKind): void {
    const widget = this.pending()?.widget;
    if (!widget) return;
    const metrics = metricsFor(kind);
    const metric = metrics.includes(widget.metric) ? widget.metric : metrics[0];
    this.patchWidget({
      kind,
      metric,
      target: metric === widget.metric ? widget.target : defaultTargets[metric] ?? null,
    });
  }

  setKindFromInput(value: string): void {
    const kind = this.catalogKinds.find((candidate) => candidate === value);
    if (kind) this.setKind(kind);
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
    this.catalogOpen.set(true);
    this.catalogCategory.set('all');
    this.catalogSearch.set('');
    this.selectedKind.set(this.catalogKinds[0] ?? null);
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLInputElement>('.catalog-search')?.focus());
  }

  closeCatalog(): void {
    this.catalogOpen.set(false);
    requestAnimationFrame(() => this.host.nativeElement.querySelector<HTMLButtonElement>('.add-visual')?.focus());
  }

  catalogKeydown(event: KeyboardEvent): void {
    if (!this.catalogOpen()) return;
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
    const offsets: Record<string, number> = {
      ArrowRight: 1, ArrowDown: 4, ArrowLeft: -1, ArrowUp: -4,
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

  addGroupMetric(): void {
    const widget = this.pending()?.widget;
    if (!widget) return;
    const current = widget.groupMetrics?.length ? widget.groupMetrics : [widget.metric];
    if (current.length >= maxGroupMetrics) return;
    const next = this.groupMetricOptions.find(metric => !current.includes(metric));
    if (next) this.patchWidget({ groupMetrics: [...current, next] });
  }

  addGroupField(widget: BoardWidget): void {
    const current = widget.groupMetrics?.length ? widget.groupMetrics : [widget.metric];
    if (current.length >= maxGroupMetrics) return;
    const next = this.groupMetricOptions.find(metric => !current.includes(metric));
    if (!next) return;
    const updated = { ...widget, groupMetrics: [...current, next] };
    this.updateWidgets(this.board().widgets.map(item => item.id === widget.id ? updated : item));
    this.open('widget', updated);
  }

  removeGroupMetric(metric: WidgetMetric): void {
    const widget = this.pending()?.widget;
    if (!widget) return;
    const current = widget.groupMetrics?.length ? widget.groupMetrics : [widget.metric];
    if (current.length > 1) this.patchWidget({ groupMetrics: current.filter(item => item !== metric) });
  }

  setGroupMetric(index: number, value: string): void {
    const metric = this.groupMetricOptions.find(item => item === value);
    const widget = this.pending()?.widget;
    if (!metric || !widget) return;
    const current = widget.groupMetrics?.length ? [...widget.groupMetrics] : [widget.metric];
    if (current.some((item, currentIndex) => currentIndex !== index && item === metric)) return;
    current[index] = metric;
    this.patchWidget({ groupMetrics: current });
  }

  setKpiVariant(value: string): void {
    const variant = (Object.keys(kpiVariantLabels) as KpiVariant[]).find(item => item === value);
    if (variant) this.patchWidget({ kpiVariant: variant });
  }

  setTarget(value: string): void {
    const target = value.trim() === '' ? null : Number(value);
    if (target === null || (Number.isFinite(target) && target >= 0)) this.patchWidget({ target });
  }

  setMetricFromInput(value: string): void {
    const metric = this.availableMetrics().find((candidate) => candidate === value);
    const widget = this.pending()?.widget;
    if (metric && widget && metric !== widget.metric) {
      this.patchWidget(widget.kind === 'kpi'
        ? { metric, target: defaultTargets[metric] ?? null }
        : { metric });
    }
  }

  setPeriodFromInput(value: string): void {
    const period = (Object.keys(periodLabels) as WidgetPeriod[]).find((candidate) => candidate === value);
    if (period) this.patchWidget({ period });
  }

  setTemplateFromInput(value: string): void {
    const template = this.templates.find((candidate) => candidate.key === value)?.key;
    if (template) this.patchForm({ template });
  }

  dialogClosed(): void {
    if (!this.dialog().nativeElement.open) {
      this.pending.set(null);
    }
  }

  dismissOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  apply(): void {
    const form = this.pending();
    if (!form || this.nameError()) return;
    const board = this.board();
    const state = this.layout();
    const name = form.name.trim();
    switch (form.action) {
      case 'new':
      case 'duplicate': {
        const next = createBoard(form.action === 'new' ? form.template : board.template, name);
        if (form.action === 'duplicate') next.widgets = board.widgets.map((widget) => ({ ...widget, id: crypto.randomUUID() }));
        this.save({ ...state, active: next.id, boards: [...state.boards, next] });
        break;
      }
      case 'rename':
        this.save({ ...state, boards: state.boards.map((b) => b.id === board.id ? { ...b, name } : b) });
        break;
      case 'delete': {
        if (state.boards.length === 1) return;
        const boards = state.boards.filter((b) => b.id !== board.id);
        this.save({ ...state, boards, active: boards[0].id });
        break;
      }
      case 'reset':
        this.updateWidgets(createBoard(board.template, board.name).widgets);
        break;
      case 'remove':
        this.updateWidgets(board.widgets.filter((item) => item.id !== form.widget?.id));
        break;
      case 'widget': {
        const widget = form.widget;
        if (!widget) return;
        this.updateWidgets(board.widgets.some((item) => item.id === widget.id)
          ? board.widgets.map((item) => item.id === widget.id ? widget : item)
          : [...board.widgets, widget]);
        break;
      }
    }
    this.close();
  }

  move(id: string, target: number): void {
    const widgets = [...this.board().widgets];
    const source = widgets.findIndex((w) => w.id === id);
    if (source < 0 || target < 0 || target >= widgets.length || target === source) return;
    widgets.splice(target, 0, widgets.splice(source, 1)[0]);
    this.updateWidgets(widgets);
  }

  startDrag(event: DragEvent, id: string): void {
    if (!this.editing() || !event.dataTransfer) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
    const item = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-widget]');
    if (item) event.dataTransfer.setDragImage(item, 16, 16);
    this.dragged.set(id);
  }
  enterTile(event: DragEvent, id: string): void {
    if (!this.editing() || !this.dragged()) return;
    event.preventDefault();
    this.over.set(id);
  }
  drop(event: DragEvent, index: number): void {
    if (!this.editing() || !this.dragged()) return;
    event.preventDefault();
    this.move(this.dragged(), index);
    this.endDrag();
  }
  endDrag(): void { this.dragged.set(''); this.over.set(''); }

  widgetWidth(widget: BoardWidget): BoardWidget['width'] {
    const preview = this.resizing();
    return preview?.widgetId === widget.id ? preview.width : widget.width;
  }

  widgetHeight(widget: BoardWidget): BoardWidget['height'] {
    const preview = this.resizing();
    return preview?.widgetId === widget.id ? preview.height : widget.height;
  }

  startResize(event: PointerEvent, widget: BoardWidget): void {
    if (!this.editing() || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const grid = this.grid().nativeElement;
    const styles = getComputedStyle(grid);
    const columnGap = Number.parseFloat(styles.columnGap) || 0;
    const rowGap = Number.parseFloat(styles.rowGap) || 0;
    const rowHeight = Number.parseFloat(styles.getPropertyValue('--board-row-height')) || 0;
    const columnSize = (grid.clientWidth - (columns - 1) * columnGap) / columns;
    if (columnSize <= 0 || rowHeight <= 0) return;

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.resizing.set({
      pointerId: event.pointerId,
      widgetId: widget.id,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: widget.width,
      startHeight: widget.height,
      width: widget.width,
      height: widget.height,
      columnSize,
      rowStep: rowHeight + rowGap,
    });
  }

  @HostListener('window:pointermove', ['$event'])
  resizeByPointer(event: PointerEvent): void {
    const current = this.resizing();
    if (!current || event.pointerId !== current.pointerId) return;
    const requestedWidth = current.startWidth + Math.round((event.clientX - current.startX) / current.columnSize);
    const width = widths.reduce((closest, candidate) =>
      Math.abs(candidate - requestedWidth) < Math.abs(closest - requestedWidth) ? candidate : closest);
    const startHeight = widgetHeights.indexOf(current.startHeight);
    const requestedHeight = startHeight + Math.round((event.clientY - current.startY) / current.rowStep);
    const heightIndex = Math.max(0, Math.min(widgetHeights.length - 1, requestedHeight));
    this.resizing.set({ ...current, width, height: widgetHeights[heightIndex] });
  }

  @HostListener('window:pointerup', ['$event'])
  @HostListener('window:pointercancel', ['$event'])
  finishResize(event: PointerEvent): void {
    const preview = this.resizing();
    if (!preview || event.pointerId !== preview.pointerId) return;
    this.resizing.set(null);
    const widgets = this.board().widgets.map((widget) => widget.id === preview.widgetId
      ? { ...widget, width: preview.width, height: preview.height }
      : widget);
    if (preview.width !== preview.startWidth || preview.height !== preview.startHeight) this.updateWidgets(widgets);
  }

  resizeByKeyboard(event: KeyboardEvent, widget: BoardWidget): void {
    const widthIndex = widths.indexOf(widget.width);
    const heightIndex = widgetHeights.indexOf(widget.height);
    const changes: Partial<Pick<BoardWidget, 'width' | 'height'>> = {};
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      changes.width = widths[Math.max(0, Math.min(widths.length - 1, widthIndex + direction))];
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const direction = event.key === 'ArrowUp' ? 1 : -1;
      changes.height = widgetHeights[Math.max(0, Math.min(widgetHeights.length - 1, heightIndex + direction))];
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.updateWidgets(this.board().widgets.map((item) => item.id === widget.id ? { ...item, ...changes } : item));
  }

  moveByKeyboard(event: KeyboardEvent, id: string, index: number): void {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    event.stopPropagation();
    this.move(id, index + (event.key === 'ArrowDown' ? 1 : -1));
  }
}
