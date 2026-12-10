import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline, trashOutline } from 'ionicons/icons';
import {
  backgroundLabels, defaultTargets, defaultText, fontLabels, heightLabels, kindLabels, kpiVariantLabels, maxGroupMetrics, maxTextLength,
  metricLabels, metricsFor, periodLabels, targetFor, textSizeLabels, validImageUrl, validText, visualCatalog, widgetLabel, widths,
  type BoardWidget, type KpiVariant, type TextFont, type TextSize, type WidgetBackground, type WidgetKind, type WidgetMetric, type WidgetPeriod,
} from '../../../shared/paneles/board-layout';

type Tab = 'data' | 'style' | 'position';
const entries = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map(key => ({ key, label: labels[key] }));
const find = <K extends string>(keys: readonly K[], value: string): K | undefined => keys.find(key => key === value);
const kpiFields = ['kpiVariant', 'target', 'groupMetrics'] as const;
const textFields = ['text', 'textSize', 'uppercase', 'font'] as const;
const defaultColor = '#118dff';

/** Convierte una visualización a otro tipo conservando la métrica si es compatible. */
export function convertWidget(widget: BoardWidget, kind: WidgetKind, imageUrl?: string): BoardWidget {
  const metrics = metricsFor(kind);
  const metric = metrics.includes(widget.metric) ? widget.metric : metrics[0];
  const next: BoardWidget = { ...widget, kind, metric };
  if (kind === 'image') next.imageUrl = imageUrl; else delete next.imageUrl;
  if (kind === 'kpi') {
    next.kpiVariant ??= 'trend';
    next.target = metric === widget.metric ? widget.target : defaultTargets[metric] ?? null;
  } else {
    for (const field of kpiFields) delete next[field];
  }
  if (kind === 'text') {
    next.text = validText(widget.text) ? widget.text : defaultText;
    next.height = 'compact';
  } else {
    for (const field of textFields) delete next[field];
    if (next.background === 'none') delete next.background;
  }
  return next;
}

/** Panel lateral de propiedades. Cada cambio se emite al instante como la visualización completa. */
@Component({
  selector: 'app-tablero-inspector',
  templateUrl: './tablero-inspector.component.html',
  styleUrl: './tablero-inspector.component.scss',
  imports: [IonIcon],
})
export class TableroInspectorComponent {
  readonly widget = input.required<BoardWidget>();
  readonly index = input.required<number>();
  readonly count = input.required<number>();
  /** Visualización aún no agregada (imagen sin URL válida). */
  readonly isNew = input(false);
  readonly changed = output<BoardWidget>();
  readonly moved = output<number>();
  readonly removed = output<void>();
  readonly closed = output<void>();
  readonly added = output<BoardWidget>();

  readonly tabs = [{ key: 'data', label: 'Datos' }, { key: 'style', label: 'Estilo' }, { key: 'position', label: 'Posición' }] as const;
  readonly tab = signal<Tab>('data');
  readonly icons = { close: closeOutline, remove: trashOutline };
  readonly kinds = entries(kindLabels);
  readonly periods = entries(periodLabels);
  readonly heights = entries(heightLabels);
  readonly kpiVariants = entries(kpiVariantLabels);
  readonly textSizes = entries(textSizeLabels);
  readonly fonts = entries(fontLabels);
  readonly maxTextLength = maxTextLength;
  readonly widths = widths;
  readonly metricLabels = metricLabels;
  readonly groupOptions = metricsFor('kpi');
  readonly maxGroupMetrics = maxGroupMetrics;
  readonly defaultColor = defaultColor;
  readonly title = computed(() => widgetLabel(this.widget()));
  readonly visual = computed(() => visualCatalog[this.widget().kind]);
  readonly metrics = computed(() => metricsFor(this.widget().kind));
  readonly isGroup = computed(() => this.widget().kind === 'kpi' && this.widget().kpiVariant === 'group');
  readonly groupMetrics = computed(() => this.widget().groupMetrics?.length ? this.widget().groupMetrics! : [this.widget().metric]);
  readonly showTarget = computed(() => {
    const widget = this.widget();
    return widget.kind === 'gauge' || (widget.kind === 'kpi' && (widget.kpiVariant === 'target' || widget.kpiVariant === 'status'));
  });
  readonly target = computed(() => targetFor(this.widget()));
  readonly hasColor = computed(() => !['image', 'map', 'table'].includes(this.widget().kind));
  readonly isText = computed(() => this.widget().kind === 'text');
  /** «Sin fondo» solo se ofrece en textos: en gráficos dejaría la visualización sin límites visibles. */
  readonly backgrounds = computed(() => entries(backgroundLabels).filter(item => item.key !== 'none' || this.isText()));
  readonly textDraft = linkedSignal(() => this.widget().text ?? '');
  readonly textError = computed(() => validText(this.textDraft()) ? '' : 'Escribe un texto de hasta 160 caracteres.');
  readonly positions = computed(() => Array.from({ length: this.count() }, (_, index) => index));
  /** Tipo elegido en el selector; para «Imagen» no se aplica hasta tener una URL válida. */
  readonly kindChoice = linkedSignal(() => this.widget().kind);
  readonly imageUrl = linkedSignal(() => this.widget().imageUrl ?? '');
  readonly imageValid = computed(() => validImageUrl(this.imageUrl().trim()));
  readonly imagePending = computed(() => this.kindChoice() === 'image' && (this.isNew() || this.widget().kind !== 'image'));

  private emit(patch: Partial<BoardWidget>): void {
    this.changed.emit({ ...this.widget(), ...patch });
  }

  setKind(value: string): void {
    const kind = find(this.kinds.map(item => item.key), value);
    if (!kind) return;
    this.kindChoice.set(kind);
    if (kind !== 'image') this.changed.emit(convertWidget(this.widget(), kind));
  }

  setImage(value: string): void {
    this.imageUrl.set(value);
    const url = value.trim();
    if (!this.imagePending() && validImageUrl(url)) this.emit({ imageUrl: url });
  }

  applyImage(): void {
    if (!this.imageValid()) return;
    const widget = convertWidget(this.widget(), 'image', this.imageUrl().trim());
    if (this.isNew()) this.added.emit(widget); else this.changed.emit(widget);
  }

  setMetric(value: string): void {
    const metric = find(this.metrics(), value);
    const widget = this.widget();
    if (!metric || metric === widget.metric) return;
    this.emit(widget.kind === 'kpi' ? { metric, target: defaultTargets[metric] ?? null } : { metric });
  }

  setPeriod(value: string): void {
    const period = find<WidgetPeriod>(this.periods.map(item => item.key), value);
    if (period) this.emit({ period });
  }

  setVariant(value: string): void {
    const kpiVariant = find<KpiVariant>(this.kpiVariants.map(item => item.key), value);
    if (kpiVariant) this.emit({ kpiVariant });
  }

  setTarget(value: string): void {
    const target = value.trim() === '' ? null : Number(value);
    if (target === null || (Number.isFinite(target) && target >= 0)) this.emit({ target });
  }

  setGroupMetric(index: number, value: string): void {
    const metric = find(this.groupOptions, value);
    const current = [...this.groupMetrics()];
    if (!metric || current.some((item, position) => position !== index && item === metric)) return;
    current[index] = metric;
    this.emit({ groupMetrics: current });
  }

  addGroupMetric(): void {
    const current = this.groupMetrics();
    const next = this.groupOptions.find(metric => !current.includes(metric));
    if (next && current.length < maxGroupMetrics) this.emit({ groupMetrics: [...current, next] });
  }

  removeGroupMetric(metric: WidgetMetric): void {
    const current = this.groupMetrics();
    if (current.length > 1) this.emit({ groupMetrics: current.filter(item => item !== metric) });
  }

  setColor(value: string | undefined): void {
    this.emit({ color: value });
  }

  setBackground(value: string): void {
    this.emit({ background: find<WidgetBackground>(this.backgrounds().map(item => item.key), value) });
  }

  /** El texto se guarda mientras se escribe, pero solo si es válido; vacío no se guarda. */
  setText(value: string): void {
    this.textDraft.set(value);
    if (validText(value) && value !== this.widget().text) this.emit({ text: value });
  }

  setTextSize(textSize: TextSize): void {
    this.emit({ textSize: textSize === 'medium' ? undefined : textSize });
  }

  setUppercase(uppercase: boolean): void {
    this.emit({ uppercase: uppercase || undefined });
  }

  setFont(value: string): void {
    const font = find<TextFont>(this.fonts.map(item => item.key), value);
    if (font) this.emit({ font: font === 'sans' ? undefined : font });
  }

  setWidth(width: BoardWidget['width']): void {
    this.emit({ width });
  }

  setHeight(value: string): void {
    const height = find(this.heights.map(item => item.key), value);
    if (height) this.emit({ height });
  }
}
