import { NgTemplateOutlet } from '@angular/common';
import { BoardTextComponent } from '../../shared/paneles/board-text.component';
import { SceneRectDirective } from '../../shared/paneles/scene-rect.directive';
import { LocalCanvas, textStyles, type CanvasCard, type CanvasStyle } from './local-canvas';
import { sceneImage, storeScene, type BrowserScene, type CanvasFilters, type CanvasRect } from '../../shared/paneles/browser-scene';
import { IonIcon } from '@ionic/angular';
import { expandOutline, trashOutline } from 'ionicons/icons';
import { BoardVisualCatalogComponent } from './board-visual-catalog.component';
import { publishDraft, saveDrafts } from '../../shared/paneles/board-api';
import {
  Component, ElementRef, HostListener, TemplateRef, computed, effect, inject, input, linkedSignal, signal, viewChild,
} from '@angular/core';
import {
  validImageUrl, widgetLabel, BoardLayout, BoardTemplate, BoardWidget, KpiVariant, WidgetKind, WidgetMetric, WidgetPeriod,
  createBoard, defaultTargets, kindLabels, kpiVariantLabels, makeWidget,
  maxGroupMetrics, metricLabels, metricsFor, periodLabels, targetFor, templateLabels, widths,
} from '../../shared/paneles/board-layout';

type Action = 'new' | 'rename' | 'duplicate' | 'delete' | 'reset' | 'widget' | 'remove' | 'text';
interface PendingAction {
  action: Action;
  name: string;
  template: BoardTemplate;
  widget: BoardWidget | null;
  newWidget: boolean;
  position: number;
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
const entries = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((key) => ({ key, label: labels[key] }));

@Component({
  selector: 'app-board-editor',
  imports: [NgTemplateOutlet, IonIcon, BoardVisualCatalogComponent, BoardTextComponent, SceneRectDirective],
  templateUrl: './board-editor.component.html',
  styleUrl: './board-editor.component.scss',
})
export class BoardEditorComponent {
  readonly validImageUrl = validImageUrl;
  readonly widgetLabel = widgetLabel;

  @HostListener('document:click', ['$event'])
  dismissMenus(event: MouseEvent): void {
    const target = event.target;
    for (const menu of this.host.nativeElement.querySelectorAll<HTMLDetailsElement>('details.context-menu[open]')) {
      if (target instanceof Element && (!menu.contains(target) || target.closest('button'))) menu.open = false;
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  dismissMenuOnEscape(event: Event): void {
    const menu = this.host.nativeElement.querySelector<HTMLDetailsElement>('details.context-menu[open]');
    if (!menu) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }

  readonly sizePresets = sizePresets;
  readonly token = input.required<string>();
  readonly startEditing = input(false);
  readonly initialLayout = input.required<BoardLayout>();
  readonly widgetTemplate = input.required<TemplateRef<{ $implicit: BoardWidget }>>();
  readonly filterTemplate = input.required<TemplateRef<unknown>>();
  readonly filters = input<CanvasFilters>();
  readonly sceneImage = sceneImage;
  readonly backgroundError = signal('');

  setImage(url: string): void {
    const image = url.trim();
    if (image && !/^https?:\/\//i.test(image)) {
      this.backgroundError.set('Introduce una URL http o https válida.');
      return;
    }
    this.backgroundError.set('');
    this.canvas().background({ ...this.canvas().data().background, image });
  }

  async uploadBackground(field: HTMLInputElement): Promise<void> {
    const file = field.files?.[0];
    field.value = '';
    if (!file) return;
    if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 800_000) {
      this.backgroundError.set('Elige una imagen PNG, JPEG o WebP de hasta 800 KB.');
      return;
    }
    const canvas = this.canvas();
    const reader = new FileReader();
    reader.onload = () => {
      if (this.canvas() !== canvas) return;
      canvas.background({ ...canvas.data().background, image: String(reader.result) });
      this.backgroundError.set('');
    };
    reader.onerror = () => this.backgroundError.set('No se pudo leer la imagen.');
    reader.readAsDataURL(file);
  }

  private captureScene(): BrowserScene {
    const grid = this.grid().nativeElement;
    const items: Record<string, CanvasRect> = {};
    const order: string[] = [];
    let height = grid.clientHeight;
    for (const tile of grid.querySelectorAll<HTMLElement>(':scope > [data-widget]')) {
      const id = tile.dataset['widget']!;
      const rect = { x: tile.offsetLeft, y: tile.offsetTop, width: tile.offsetWidth, height: tile.offsetHeight };
      items[id] = rect;
      order.push(id);
      height = Math.max(height, rect.y + rect.height);
    }
    const geometry = { width: grid.clientWidth, height, items, order };
    const canvas = this.canvas();
    canvas.geometry(geometry);
    const { cards, styles, background } = canvas.data();
    return { ...geometry, cards, styles, background, filters:this.filters() };
  }
  readonly filtersOpen = signal(false);

  selectDraftTextStyle(value: string): void {
    const selected = this.textStyles.find(item => item.key === value);
    if (selected) this.editText({ style: selected.key });
  }

  addLocalCard(kind: 'text' | 'filter'): void {
    const id = this.canvas().add(kind);
    requestAnimationFrame(() => {
      const card = this.grid().nativeElement.querySelector<HTMLElement>(`[data-widget="${id}"]`);
      card?.querySelector<HTMLElement>(kind === 'text' ? 'textarea' : '.move-handle')?.focus();
    });
  }
  readonly layout = linkedSignal(() => this.initialLayout());
  readonly board = computed(() => this.layout().boards.find((item) => item.id === this.layout().active)!);
  readonly positionSlots = computed(() => Array.from({ length: this.board().widgets.length + Number(!!this.pending()?.newWidget) }));
  readonly editing = linkedSignal(() => { this.token(); return this.startEditing(); });
  readonly railCollapsed = signal(true);
  readonly icons = { expandOutline, trashOutline };
  readonly focusedWidget = signal<BoardWidget | null>(null);
  readonly widgetTab = signal<'data' | 'style' | 'position'>('data');
  readonly inspectorTabs = [
    { key: 'data', label: 'Datos' }, { key: 'style', label: 'Estilo' }, { key: 'position', label: 'Posición' },
  ] as const;
  readonly saveStatus = signal<'saved' | 'pending' | 'saving' | 'error'>('saved');
  constructor() {
    effect(onCleanup => {
      const layout = this.layout();
      if (this.saveStatus() !== 'pending') return;
      const timer = setTimeout(() => { if (this.layout() === layout) void this.persist(); }, 850);
      onCleanup(() => clearTimeout(timer));
    });
  }

  chooseSize(width: BoardWidget['width']): void {
    this.patchWidget({ width });
  }

  readonly dragged = signal('');
  readonly owner = input('');
  private readonly boardId = computed(() => this.board().id);
  readonly canvas = computed(() => new LocalCanvas(this.owner(), this.boardId()));
  readonly textStyles = entries(textStyles);
  readonly textDraft = signal<{ card: CanvasCard; format: CanvasStyle } | null>(null);
  openText(card: CanvasCard): void {
    this.textDraft.set({ card: { ...card }, format: { ...this.canvas().data().styles[card.id] } });
    this.open('text');
  }
  formatText(patch: CanvasStyle): void {
    this.textDraft.update(d => d && ({ ...d, format: { ...d.format, ...patch } }));
  }
  editText(patch: Partial<Pick<CanvasCard,'content' | 'style'>>): void {
    this.textDraft.update(d => d && ({ ...d, card: { ...d.card, ...patch } }));
  }
  private drag?: { id: string; pointer: number; clientX: number; clientY: number; x: number; y: number; minX: number; maxX: number; minY: number };
  readonly resizing = signal<ResizePreview | null>(null);
  readonly message = signal('');
  readonly catalog = viewChild(BoardVisualCatalogComponent);
  readonly recipient = signal('*');
  readonly history = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly future = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly saving = signal(false);
  private inFlight?: Promise<void>;
  readonly pending = signal<PendingAction | null>(null);
  readonly metricLabels = metricLabels;
  readonly kindLabels = kindLabels;
  readonly kpiVariantLabels = kpiVariantLabels;
  readonly catalogKinds = Object.keys(kindLabels) as WidgetKind[];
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
    this.saveStatus.set('pending');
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
    this.endDrag();
  }

  undo(): void {
    const previous = this.history().at(-1);
    if (!previous) return;
    this.future.update(items => [...items, this.layout()]);
    this.history.update(items => items.slice(0, -1));
    this.layout.set(previous);
    this.saveStatus.set('pending');
    this.message.set('Cambios sin guardar.');
  }

  redo(): void {
    const next = this.future().at(-1);
    if (!next) return;
    this.history.update(items => [...items, this.layout()]);
    this.future.update(items => items.slice(0, -1));
    this.layout.set(next);
    this.saveStatus.set('pending');
    this.message.set('Cambios sin guardar.');
  }

  saveDraft(): void {
    void this.persist();
  }

  async flushChanges(): Promise<boolean> {
    if (this.inFlight) await this.inFlight;
    while (this.saveStatus() !== 'saved') {
      await this.persist();
      if (this.saveStatus() === 'error') return false;
    }
    return true;
  }

  publish(): void {
    if (this.inFlight) return;
    const recipient = this.recipient().trim();
    if (recipient !== '*' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      this.message.set('Indica el correo del gerente o * para todos.'); return;
    }
    void this.persist(recipient);
  }

  private persist(recipient?: string): Promise<void> {
    this.inFlight ??= this.writeSnapshot(recipient).finally(() => { this.inFlight = undefined; });
    return this.inFlight;
  }

  private async writeSnapshot(recipient?: string): Promise<void> {
    const layout = this.layout();
    const token = this.token();
    this.saving.set(true);
    this.saveStatus.set('saving');
    try {
      const scene = this.captureScene();
      await saveDrafts(token, layout);
      if (recipient) {
        await publishDraft(token, layout.active, recipient);
        storeScene(layout.active, recipient, scene);
      }
      this.saveStatus.set(this.layout() === layout ? 'saved' : 'pending');
      if (this.token() === token && this.layout() === layout) {
        this.message.set(recipient ? 'Panel publicado para Gerencia.' : 'Borrador guardado.');
      }
    } catch (error) {
      this.saveStatus.set('error');
      if (this.token() === token) this.message.set(error instanceof Error ? error.message : 'No se pudo guardar.');
    } finally {
      this.saving.set(false);
    }
  }

  duplicateWidget(widget: BoardWidget): void {
    this.updateWidgets([...this.board().widgets, { ...widget, id: crypto.randomUUID() }]);
  }

  addWidget(kind: WidgetKind): void {
    this.open('widget', makeWidget(kind, metricsFor(kind)[0]), true);
  }

  open(action: Action, widget?: BoardWidget, newWidget = false): void {
    this.widgetTab.set('data');
    this.host.nativeElement.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu => menu.open = false);
    const board = this.board();
    const name = action === 'duplicate' ? `${board.name.slice(0, 55)} (copia)` : action === 'rename' ? board.name : '';
    this.pending.set({
      action, name, template: 'operation',
      widget: widget ? { ...widget } : action === 'widget' ? makeWidget('line', 'tonnes') : null,
      newWidget, position: newWidget ? board.widgets.length : board.widgets.findIndex(item => item.id === widget?.id),
    });
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    requestAnimationFrame(() => (dialog.querySelector<HTMLElement>('[aria-pressed="true"], [data-initial]') ?? dialog.querySelector<HTMLElement>('button'))?.focus());
  }

  openWidgetTab(widget: BoardWidget, tab: 'style' | 'position'): void {
    this.open('widget', widget);
    this.widgetTab.set(tab);
  }

  setWidgetBackground(value: string): void {
    this.patchWidget({ background: value === 'muted' || value === 'accent' ? value : undefined });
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
      kind, imageUrl: kind === 'image' ? widget.imageUrl : undefined,
      metric,
      target: metric === widget.metric ? widget.target : defaultTargets[metric] ?? null,
    });
  }

  setKindFromInput(value: string): void {
    const kind = this.catalogKinds.find((candidate) => candidate === value);
    if (kind) this.setKind(kind);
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
    this.open('widget', widget);
    this.addGroupMetric();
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
      case 'text': {
        const draft = this.textDraft();
        if (!draft) return;
        this.canvas().edit(draft.card.id, { style: draft.card.style, content: draft.card.content });
        this.canvas().style(draft.card.id, draft.format);
        break;
      }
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
        if (!widget || (widget.kind === 'image' && !validImageUrl(widget.imageUrl))) return;
        const widgets = board.widgets.filter(item => item.id !== widget.id);
        widgets.splice(form.position, 0, widget);
        this.updateWidgets(widgets);
        break;
      }
    }
    this.close();
  }


  startDrag(event: PointerEvent, id: string): void {
    if (!this.editing() || !event.isPrimary || event.button !== 0) return;
    const handle = event.currentTarget as HTMLElement;
    const tile = handle.closest('article')!.getBoundingClientRect();
    const grid = this.grid().nativeElement.getBoundingClientRect();
    const { x = 0, y = 0 } = this.canvas().data().styles[id] ?? {};
    this.drag = { id, pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY,
      x, y, minX: x + grid.left - tile.left, maxX: x + grid.right - tile.right, minY: y + grid.top - tile.top };
    handle.setPointerCapture(event.pointerId);
    this.dragged.set(id);
  }

  moveDrag(event: PointerEvent, finish = false): void {
    const drag = this.drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    this.canvas().style(drag.id, {
      x: Math.max(drag.minX, Math.min(drag.maxX, drag.x + event.clientX - drag.clientX)),
      y: Math.max(drag.minY, drag.y + event.clientY - drag.clientY),
    }, finish);
    if (finish) { this.drag = undefined; this.dragged.set(''); }
  }

  endDrag(): void {
    if (this.drag) this.canvas().style(this.drag.id, { x: this.drag.x, y: this.drag.y }, false);
    this.drag = undefined;
    this.dragged.set('');
  }

  widgetWidth(widget: BoardWidget): BoardWidget['width'] {
    const preview = this.resizing();
    return preview?.widgetId === widget.id ? preview.width : widget.width;
  }

  widgetHeight(widget: BoardWidget): BoardWidget['height'] {
    const preview = this.resizing();
    return preview?.widgetId === widget.id ? preview.height : widget.height;
  }

  localSize(id: string): Pick<BoardWidget, 'id' | 'width' | 'height'> {
    const style = this.canvas().data().styles[id];
    return { id, width: widths.find(width => width === style?.width) ?? 6, height: widgetHeights[Math.min(2,(style?.height || 3)-1)] };
  }

  startResize(event: PointerEvent, widget: Pick<BoardWidget,'id' | 'width' | 'height'>): void {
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
    if (event.type === 'pointercancel') return;
    if (this.canvas().data().cards.some(card => card.id === preview.widgetId)) {
      const rows = widgetHeights.indexOf(preview.height) + 1;
      this.canvas().style(preview.widgetId, {
        ...(preview.width !== preview.startWidth && { width: preview.width, maxWidthPx: undefined }),
        ...(preview.height !== preview.startHeight && { height: rows, minHeightPx: rows * preview.rowStep }),
      });
      return;
    }
    const widgets = this.board().widgets.map((widget) => widget.id === preview.widgetId
      ? { ...widget, width: preview.width, height: preview.height }
      : widget);
    if (preview.width !== preview.startWidth || preview.height !== preview.startHeight) this.updateWidgets(widgets);
  }

  resizeByKeyboard(event: KeyboardEvent, widget: Pick<BoardWidget,'id' | 'width' | 'height'>): void {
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
    if (this.canvas().data().cards.some(card => card.id === widget.id)) {
      this.canvas().style(widget.id, changes.width ? { width: changes.width, maxWidthPx: undefined } : { height: widgetHeights.indexOf(changes.height!) + 1, minHeightPx: (widgetHeights.indexOf(changes.height!) + 1) * 116 });
      return;
    }
    this.updateWidgets(this.board().widgets.map((item) => item.id === widget.id ? { ...item, ...changes } : item));
  }

  moveByKeyboard(event: KeyboardEvent, id: string): void {
    const offsets: Record<string, [number, number]> = {
      ArrowUp: [0, -8], ArrowDown: [0, 8], ArrowLeft: [-8, 0], ArrowRight: [8, 0],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const { x = 0, y = 0 } = this.canvas().data().styles[id] ?? {};
    const rect = (event.currentTarget as HTMLElement).closest('article')!.getBoundingClientRect();
    const grid = this.grid().nativeElement.getBoundingClientRect();
    this.canvas().style(id, { x: x + Math.max(grid.left - rect.left, Math.min(grid.right - rect.right, offset[0])),
      y: y + Math.max(grid.top - rect.top, offset[1]) });
  }
}
