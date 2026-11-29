import { NgTemplateOutlet } from '@angular/common';
import { IonIcon } from '@ionic/angular';
import { barChartOutline, statsChartOutline, trendingUpOutline, pieChartOutline, speedometerOutline, mapOutline, gridOutline, funnelOutline, listOutline, pulseOutline } from 'ionicons/icons';
import { publishDraft, saveDrafts } from '../../shared/paneles/board-api';
import {
  Component, ElementRef, HostListener, TemplateRef, computed, inject, input, linkedSignal, signal, viewChild,
} from '@angular/core';
import {
  Board, BoardLayout, BoardTemplate, BoardWidget, WidgetKind, WidgetPeriod, createBoard, kindLabels, makeWidget,
  metricLabels, metricsFor, periodLabels, templateLabels, widths,
} from '../../shared/paneles/board-layout';

type Action = 'new' | 'rename' | 'duplicate' | 'delete' | 'reset' | 'widget' | 'remove';
interface PendingAction {
  action: Action;
  name: string;
  template: BoardTemplate;
  widget: BoardWidget | null;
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
const widgetHeights: BoardWidget['height'][] = ['compact', 'normal', 'tall'];
const maxBoardNameLength = 64;
const entries = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((key) => ({ key, label: labels[key] }));

@Component({
  selector: 'app-board-editor',
  imports: [NgTemplateOutlet, IonIcon],
  templateUrl: './board-editor.component.html',
  styleUrl: './board-editor.component.scss',
})
export class BoardEditorComponent {
  readonly kindIcons: Record<WidgetKind, string> = {
    kpi: pulseOutline, line: trendingUpOutline, area: statsChartOutline, bar: barChartOutline,
    stacked: statsChartOutline, donut: pieChartOutline, pie: pieChartOutline,
    funnel: funnelOutline, heatmap: gridOutline, gauge: speedometerOutline, table: listOutline, map: mapOutline,
  };
  readonly token = input.required<string>();
  readonly initialLayout = input.required<BoardLayout>();
  readonly widgetTemplate = input.required<TemplateRef<{ $implicit: BoardWidget }>>();
  readonly layout = linkedSignal(() => this.initialLayout());
  readonly board = computed(() => this.layout().boards.find((item) => item.id === this.layout().active)!);
  readonly editing = linkedSignal(() => { this.token(); return false; });
  readonly dragged = signal('');
  readonly over = signal('');
  readonly resizing = signal<ResizePreview | null>(null);
  readonly message = signal('');
  readonly catalogOpen = signal(false);
  readonly catalogSearch = signal('');
  readonly recipient = signal('*');
  readonly history = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly future = linkedSignal({ source: this.token, computation: (): BoardLayout[] => [] });
  readonly saving = signal(false);
  readonly filteredKinds = computed(() => this.catalogKinds.filter(kind => kindLabels[kind].toLocaleLowerCase('es').includes(this.catalogSearch().toLocaleLowerCase('es'))));
  readonly pending = signal<PendingAction | null>(null);
  readonly metricLabels = metricLabels;
  readonly kindLabels = kindLabels;
  readonly catalogKinds = Object.keys(kindLabels) as WidgetKind[];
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

  toggleEdit(): void { this.editing.update((edit) => !edit); this.endDrag(); }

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
    this.open('widget', makeWidget(kind, metricsFor(kind)[0]));
  }

  open(action: Action, widget?: BoardWidget): void {
    this.host.nativeElement.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu => menu.open = false);
    const board = this.board();
    const name = action === 'duplicate' ? `${board.name.slice(0, 55)} (copia)` : action === 'rename' ? board.name : '';
    this.pending.set({
      action, name, template: 'operation',
      widget: widget ? { ...widget } : action === 'widget' ? makeWidget('line', 'tonnes') : null,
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
    this.patchWidget({ kind, metric: metrics.includes(widget.metric) ? widget.metric : metrics[0] });
  }

  setKindFromInput(value: string): void {
    const kind = this.catalogKinds.find((candidate) => candidate === value);
    if (kind) this.setKind(kind);
  }

  setMetricFromInput(value: string): void {
    const metric = this.availableMetrics().find((candidate) => candidate === value);
    if (metric) this.patchWidget({ metric });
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
    if (!this.dialog().nativeElement.open) this.pending.set(null);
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
