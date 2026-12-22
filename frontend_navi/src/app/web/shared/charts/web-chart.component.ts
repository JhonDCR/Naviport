import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, ElementRef,
  inject, input, linkedSignal, NgZone, output, signal, viewChild,
} from '@angular/core';
import { BarChart, CustomChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, ScatterChart } from 'echarts/charts';
import type {
  BarSeriesOption, FunnelSeriesOption, GaugeSeriesOption, HeatmapSeriesOption,
  LineSeriesOption, PieSeriesOption, CustomSeriesOption, RadarSeriesOption, ScatterSeriesOption,
} from 'echarts/charts';
import { DataZoomComponent, GridComponent, RadarComponent, TooltipComponent, VisualMapComponent, LegendComponent, TitleComponent } from 'echarts/components';
import type {
  GridComponentOption, TooltipComponentOption, VisualMapComponentOption,
  LegendComponentOption, TitleComponentOption, DataZoomComponentOption, RadarComponentOption,
} from 'echarts/components';
import { init, use } from 'echarts/core';
import type { ComposeOption, EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { WebTheme } from '../ui/web-theme';
import { naviportChartTheme } from './naviport-chart-theme';
import { kindLabels, type KpiVariant, type WidgetKind } from '../paneles/board-layout';
import { tripStates } from '../paneles/board-data';
import { downloadFile } from '../ui/download-file';
import { DialogCloseComponent } from '../ui/dialog-close.component';

use([CanvasRenderer, BarChart, CustomChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, ScatterChart,
  DataZoomComponent, GridComponent, RadarComponent, TooltipComponent, VisualMapComponent, LegendComponent, TitleComponent]);

type ChartOption = ComposeOption<BarSeriesOption | FunnelSeriesOption | GaugeSeriesOption |
  HeatmapSeriesOption | LineSeriesOption | PieSeriesOption | CustomSeriesOption | RadarSeriesOption | ScatterSeriesOption |
  GridComponentOption | TooltipComponentOption | VisualMapComponentOption |
  LegendComponentOption | TitleComponentOption | DataZoomComponentOption | RadarComponentOption>;

export interface ChartPoint {
  label: string;
  value: number;
  segments?: Record<string, number>;
  dimensions?: number[];
  secondary?: number | null;
  /** Mes en curso: todavía suma datos, así que no se compara con los anteriores. */
  partial?: boolean;
}

/** Los estados del viaje conservan su color en todas las gráficas. */
const stateColors = new Map<string, string>(tripStates.map(({ label, color }) => [label, color]));
const number = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('es-EC', { notation: 'compact', maximumFractionDigits: 1 });
const weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const targetMarkerWidth = 0.008;
const dateLabel = new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeZone: 'America/Guayaquil' });
const radarLabels = ['Ocupación', 'Puntualidad', 'Finalización'];
const stackedBars = ['stacked', 'stackedHorizontal'];
const timeSeries = ['line', 'area', 'stackedArea', 'dual'];
const interchangeable: readonly (readonly WidgetKind[])[] = [['line', 'area'], ['pie', 'donut', 'rose'], ['stacked', 'stackedHorizontal']];

/** Espera tras el último cambio de tamaño antes de repintar una gráfica. */
const resizeSettleMs = 90;
/** Por debajo de este ancho la gráfica reduce sus márgenes, textos y leyenda. */
const narrowWidthPx = 280;
/** Repintados pendientes: uno por fotograma, para que un tablero con muchas gráficas no congele la página. */
const repaints = new Set<() => void>();
function queueRepaint(job: () => void): void {
  repaints.add(job);
  if (repaints.size === 1) requestAnimationFrame(drainRepaints);
}
function drainRepaints(): void {
  const [job] = repaints;
  if (!job) return;
  repaints.delete(job);
  job();
  if (repaints.size) requestAnimationFrame(drainRepaints);
}

@Component({
  selector: 'app-web-chart',
  imports: [DialogCloseComponent],
  templateUrl: './web-chart.component.html',
  styleUrl: './web-chart.component.scss',
})
export class WebChartComponent {
  readonly kind = input.required<string>();
  readonly seriesColor = input<string>();
  /** Pinta cada barra, punto o tramo con un color distinto de la paleta (gráficas de una sola serie). */
  readonly multicolor = input(false);
  readonly points = input.required<readonly ChartPoint[]>();
  readonly kpiVariant = input<KpiVariant>('trend');
  readonly target = input<number | null>(null);
  readonly unit = input('');
  readonly total = input<number | null>(null);
  readonly showTools = input(false);
  readonly activeKind = linkedSignal(() => this.kind());
  readonly compatibleKinds = computed(() => {
    const original = this.kind();
    return (interchangeable.find(group => group.some(kind => kind === original)) ?? [])
      .map(kind => ({ kind, label: kindLabels[kind] }));
  });
  readonly selectPoint = output<string>();
  readonly values = computed(() => this.points().filter(point => Number.isFinite(point.value)));
  readonly chartValues = computed(() => {
    const values = this.values();
    if (!['donut', 'pie', 'rose'].includes(this.activeKind()) || values.length <= 5) return values;
    const rest = values.slice(4);
    return [...values.slice(0, 4), {
      label: 'Otros',
      value: rest.reduce((sum, point) => sum + point.value, 0),
    }];
  });
  readonly amount = computed(() => this.total() ?? this.values().reduce((sum, point) => sum + point.value, 0));
  readonly comparison = computed(() => {
    const points = this.values().filter(point => !point.partial);
    const previous = points.at(-2);
    const last = points.at(-1);
    if (!previous || !last || previous.value === 0) return '';
    // Un porcentaje se compara en puntos: «−20 %» sobre otro porcentaje se presta a confusión.
    const inPoints = this.unit() === '%';
    const change = inPoints ? last.value - previous.value : 100 * (last.value - previous.value) / Math.abs(previous.value);
    return `${change > 0 ? '+' : ''}${number.format(change)} ${inPoints ? 'puntos' : '%'} · ${last.label} frente a ${previous.label}`;
  });
  readonly targetMet = computed(() => this.target() !== null && this.amount() >= (this.target() ?? 0));

  private readonly plot = viewChild.required<ElementRef<HTMLDivElement>>('plot');
  private readonly chart = signal<EChartsType | null>(null);
  private readonly reducedMotion = signal(false);
  private readonly narrow = signal(false);
  private readonly zone = inject(NgZone);
  private readonly theme = inject(WebTheme);
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      const element = this.plot().nativeElement;
      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      const updateMotion = () => this.reducedMotion.set(motion.matches);
      updateMotion();
      motion.addEventListener('change', updateMotion);
      // Ionic may cache pages with zero-size layouts. Initialize on the first visible size.
      // Redimensionar repinta el lienzo de ECharts: se espera a que el tamaño se asiente (menú, ventana, asas)
      // para repintar una sola vez en lugar de en cada fotograma.
      let pendingResize = 0;
      const repaint = () => {
        const chart = this.chart();
        if (chart && !chart.isDisposed() && (chart.getWidth() !== element.clientWidth || chart.getHeight() !== element.clientHeight)) {
          chart.resize({ animation: { duration: 0 } });
        }
      };
      const resize = new ResizeObserver(() => {
        if (this.kind() === 'kpi' || !element.clientWidth || !element.clientHeight) return;
        this.narrow.set(element.clientWidth < narrowWidthPx);
        if (this.chart()) {
          clearTimeout(pendingResize);
          pendingResize = window.setTimeout(() => queueRepaint(repaint), resizeSettleMs);
          return;
        }
        const instance = init(element, undefined, { renderer: 'canvas' });
        instance.on('click', event => {
          if (event.componentType !== 'series') return;
          const point = this.kind() === 'gauge'
            ? this.values().at(-1)
            : this.kind() === 'heatmap'
              ? this.values().find(item => item.label === event.name)
              : this.chartValues()[event.dataIndex];
          if (point) this.zone.run(() => this.selectPoint.emit(point.label));
        });
        this.chart.set(instance);
      });
      resize.observe(element);
      this.destroy.onDestroy(() => {
        clearTimeout(pendingResize);
        repaints.delete(repaint);
        resize.disconnect();
        motion.removeEventListener('change', updateMotion);
        this.chart()?.dispose();
      });
    }));
    afterRenderEffect(() => {
      const chart = this.chart();
      if (!chart || this.kind() === 'kpi') return;
      const options = this.options();
      this.zone.runOutsideAngular(() => chart.setOption(options, { notMerge: true }));
    });
  }

  exportImage(): { png: string; width: number; height: number } | null {
    const chart = this.chart();
    if (!chart || !this.values().length) return null;
    const backgroundColor = getComputedStyle(this.plot().nativeElement).getPropertyValue('--g-white').trim();
    const png = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor });
    return { png, width: chart.getWidth(), height: chart.getHeight() };
  }

  format(value: number): string {
    return [number.format(value), this.unit()].filter(Boolean).join(' ');
  }

  formatValue(value: number): string {
    return number.format(value);
  }

  private options(): ChartOption {
    const values = this.values();
    const chartValues = this.chartValues();
    const kind = this.activeKind();
    const narrow = this.narrow();
    const dark = this.theme.dark();
    const style = getComputedStyle(this.plot().nativeElement);
    const ink = style.getPropertyValue('--g-ink').trim();
    const muted = style.getPropertyValue('--g-muted').trim();
    const line = style.getPropertyValue('--g-line').trim();
    const surface = style.getPropertyValue('--g-white').trim();
    const theme = naviportChartTheme(dark);
    const seriesColor = this.seriesColor();
    if (seriesColor) theme.palette[0] = seriesColor;
    const accent = theme.palette[0];
    const multicolor = this.multicolor();
    const paletteAt = (index: number) => theme.palette[index % theme.palette.length];
    const common: ChartOption = {
      animation: !this.reducedMotion(),
      animationDuration: theme.animationDuration,
      animationDurationUpdate: theme.animationDurationUpdate,
      color: theme.palette, textStyle: { ...theme.textStyle, fontFamily: style.fontFamily, color: ink },
      legend: {
        show: ['donut', 'pie', 'rose', 'radar', 'dual', 'stackedArea', ...stackedBars].includes(kind),
        type: 'scroll', bottom: 0, left: 'center', padding: [4, 12], itemGap: 12,
        itemWidth: 10, itemHeight: 10, textStyle: { color: muted, fontSize: 12 },
        pageTextStyle: { color: muted }, pageIconColor: muted, pageIconInactiveColor: line,
      },
      tooltip: {
        trigger: ['bar', ...stackedBars, ...timeSeries].includes(kind) ? 'axis' : 'item',
        renderMode: 'richText', confine: true, backgroundColor: surface, borderColor: line,
        borderWidth: 1, padding: [9, 12], textStyle: { color: ink, fontSize: 13, fontFamily: style.fontFamily },
        formatter: (params) => {
          const entries = Array.isArray(params) ? params : [params];
          const first = entries[0];
          const item = kind === 'gauge'
            ? values.at(-1)
            : kind === 'heatmap'
              ? values.find(point => point.label === first?.name)
              : chartValues[first?.dataIndex ?? 0];
          if (!item) return '';
          if (stackedBars.includes(kind) || kind === 'stackedArea') {
            const details = entries.map(point => {
              const value = Number(Array.isArray(point.value) ? point.value[2] : point.value);
              return value > 0 ? `${point.seriesName ?? ''}: ${this.format(value)}` : '';
            }).filter(Boolean).slice(0, 4);
            const total = entries.reduce((sum, point) =>
              sum + Number(Array.isArray(point.value) ? point.value[2] : point.value), 0);
            return `${item.label}\n${details.join('\n')}\nTotal: ${this.format(total)}`;
          }
          if (kind === 'dual') {
            return `${item.label}\nCarga: ${this.format(item.value)}\nPuntualidad: ${item.secondary == null ? '—' : number.format(item.secondary) + ' %'}`;
          }
          if (item.dimensions) return item.label + '\n' + this.describe(item);
          if (kind === 'gauge') {
            const target = this.target();
            return `${item.label}\n${this.format(item.value)}${target === null ? '' : `\nMeta: ${this.format(target)}`}`;
          }
          if (kind === 'funnel') {
            const index = first?.dataIndex ?? 0;
            const previous = index === 0 ? item.value : chartValues[index - 1]?.value ?? 0;
            const ratio = previous > 0 ? item.value / previous * 100 : 0;
            return `${item.label}\n${this.format(item.value)}\n${number.format(ratio)}% de la etapa anterior`;
          }
          return `${item.label}\n${this.format(item.value)}`;
        },
      },
    };
    if (!values.length) return common;
    const data = chartValues.map(point => {
      const color = stateColors.get(point.label);
      return { name: point.label, value: point.value, ...(color ? { itemStyle: { color } } : {}) };
    });
    if (kind === 'radar') {
      const maximum = Math.max(100, ...chartValues.map(point => point.dimensions?.[0] ?? 0));
      return { ...common,
        radar: { radius: narrow ? '38%' : '54%', center: ['50%', '44%'], axisNameGap: narrow ? 5 : 10, axisName: { color: muted, fontSize: narrow ? 10 : 12 },
          splitArea: { show: false }, splitLine: { lineStyle: { color: line } }, axisLine: { lineStyle: { color: line } },
          indicator: radarLabels.map((name, index) => ({ name, max: index === 0 ? maximum : 100 })) },
        series: [{ type: 'radar', symbolSize: 4,
          data: chartValues.map(point => ({ name: point.label, value: point.dimensions ?? [] })) }],
      };
    }
    if (kind === 'scatter' || kind === 'gantt') {
      const gantt = kind === 'gantt';
      return { ...common, grid: { left: 16, right: 24, top: gantt ? 16 : 30, bottom: gantt ? 48 : 34, containLabel: true },
        xAxis: gantt ? { type: 'time', axisLabel: { color: muted, hideOverlap: true } }
          : { type: 'value', name: 'Días de tránsito', nameLocation: 'middle', nameGap: 24, nameTextStyle: { color: muted }, axisLabel: { color: muted, hideOverlap: true }, splitLine: { lineStyle: { color: theme.gridColor } } },
        yAxis: gantt ? { type: 'category', inverse: true, data: chartValues.map(point => point.label), axisLabel: { color: muted, width: 112, overflow: 'truncate' } }
          : { type: 'value', name: 't', nameGap: 10, nameTextStyle: { color: muted }, axisLabel: { color: muted }, splitLine: { lineStyle: { color: theme.gridColor } } },
        dataZoom: gantt ? [{ type: 'slider', xAxisIndex: 0, height: 14, bottom: 4, filterMode: 'weakFilter' }] : [],
        series: gantt ? [{
          type: 'custom', encode: { x: [1, 2], y: 0 },
          data: chartValues.map((point, index) => [index, ...(point.dimensions ?? [])]),
          renderItem: (_params, api) => {
            const row = api.value(0);
            const start = api.coord([api.value(1), row]);
            const end = api.coord([api.value(2), row]);
            const size = api.size?.([0, 1]);
            const height = Math.min(18, (Array.isArray(size) ? size[1] : 18) * 0.65);
            return { type: 'rect', shape: { x: start[0], y: start[1] - height / 2,
              width: end[0] - start[0], height }, style: { fill: multicolor ? paletteAt(Number(row)) : accent } };
          },
          clip: true,
        }] : [{ type: 'scatter', symbolSize: 9, colorBy: multicolor ? 'data' : 'series',
          data: chartValues.map(point => ({ name: point.label, value: point.dimensions ?? [] })) }],
      };
    }
    if (kind === 'donut' || kind === 'pie' || kind === 'rose') {
      return {
        ...common,
        title: kind === 'donut' ? {
          text: this.format(this.amount()), subtext: 'Total', left: 'center', top: narrow ? '24%' : '34%',
          textStyle: { color: ink, fontSize: narrow ? 14 : 19, fontWeight: 600, fontFamily: style.fontFamily },
          subtextStyle: { color: muted, fontSize: 12, fontFamily: style.fontFamily },
        } : undefined,
        legend: {
          ...common.legend, show: true, type: 'plain', bottom: 0, left: 'center', ...(narrow ? { itemGap: 5, textStyle: { color: muted, fontSize: 11 } } : {}),
          formatter: (name) => {
            const value = chartValues.find(point => point.label === name)?.value ?? 0;
            const total = chartValues.reduce((sum, point) => sum + point.value, 0);
            return total ? `${name} · ${number.format(Math.round(1000 * value / total) / 10)} %` : name;
          },
        },
        series: [{
          type: 'pie',
          center: ['50%', narrow ? '31%' : '42%'],
          radius: kind === 'pie' ? (narrow ? '54%' : '66%') : kind === 'rose' ? ['14%', narrow ? '54%' : '68%'] : narrow ? ['40%', '56%'] : ['52%', '70%'],
          roseType: kind === 'rose' ? 'radius' : undefined,
          avoidLabelOverlap: true,
          data, stillShowZeroSum: false,
          // La leyenda ya da el nombre y el porcentaje: las etiquetas sobre el dibujo se encimaban en porciones pequeñas.
          label: { show: false },
          itemStyle: { borderColor: surface, borderWidth: 1.5 },
          emphasis: { scale: false },
        }],
      };
    }
    if (kind === 'funnel') {
      const previous = (index: number) => index === 0 ? chartValues[0].value : chartValues[index - 1].value;
      return {
        ...common,
        series: [{
          type: 'funnel', data, sort: 'descending', left: '10%', width: '80%', top: 8, bottom: 8, gap: 2,
          label: {
            show: true, position: 'inside', color: theme.insideLabel, fontSize: 12,
            formatter: (params) => {
              const index = params.dataIndex;
              const ratio = previous(index) > 0 ? chartValues[index].value / previous(index) * 100 : 0;
              return `${number.format(chartValues[index].value)} · ${number.format(ratio)}%`;
            },
          },
        }],
      };
    }
    if (kind === 'gauge') {
      const last = values[values.length - 1];
      const maximum = this.unit() === '%' ? 100 : Math.max(1, ...values.map(point => point.value));
      const target = this.target();
      const ratio = target === null ? 0 : Math.max(0, Math.min(0.99, target / maximum));
      const markerEnd = Math.min(1, ratio + targetMarkerWidth);
      const base: GaugeSeriesOption = {
        type: 'gauge', startAngle: 180, endAngle: 0, min: 0, max: maximum,
        center: ['50%', '72%'], radius: '84%', pointer: { show: true, length: '54%', width: 4, itemStyle: { color: accent } },
        progress: { show: true, width: 12, itemStyle: { color: accent } },
        axisLine: { lineStyle: { width: 12, color: [[1, line]] } },
        axisTick: { show: true, distance: 3, length: 3, lineStyle: { color: muted } },
        splitNumber: 4, splitLine: { show: true, distance: 3, length: 7, lineStyle: { color: muted } },
        axisLabel: {
          show: true, distance: 14, color: muted, fontSize: 12,
          formatter: (value: number) => compact.format(value),
        },
        title: { show: false }, detail: {
          offsetCenter: [0, '-20%'], formatter: (value: number) => this.format(value),
          fontSize: 24, fontWeight: 600, color: ink, valueAnimation: !this.reducedMotion(),
        }, data: [{ name: last.label, value: last.value }],
      };
      const series: GaugeSeriesOption[] = [base];
      if (target !== null) {
        series.push({
          type: 'gauge', startAngle: 180, endAngle: 0, min: 0, max: maximum,
          center: ['50%', '72%'], radius: '84%', pointer: { show: false },
          progress: { show: false },
          axisLine: { lineStyle: { width: 12, color: [
            [ratio, 'transparent'], [markerEnd, dark ? ink : '#252423'], [1, 'transparent'],
          ] } },
          axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
          detail: { show: false }, title: { show: false }, data: [{ value: 0 }], z: 3,
        });
      }
      return { ...common, series };
    }
    if (kind === 'heatmap') {
      const cells = values.map(point => point.label.split(' · '));
      const rows = [...new Set(cells.map(cell => cell[0]))];
      const columns = cells.every(cell => weekdays.includes(cell[1]))
        ? weekdays : [...new Set(cells.map(cell => cell[1] || 'Total'))];
      const matrix = Array.from({ length: rows.length + 1 }, () => Array(columns.length + 1).fill(0) as number[]);
      cells.forEach((cell, index) => {
        const x = columns.indexOf(cell[1] || 'Total');
        const y = rows.indexOf(cell[0]);
        matrix[y][x] += values[index].value;
        matrix[y][columns.length] += values[index].value;
        matrix[rows.length][x] += values[index].value;
        matrix[rows.length][columns.length] += values[index].value;
      });
      const xLabels = [...columns, 'Total'];
      const yLabels = [...rows, 'Total'];
      const heatData = matrix.flatMap((row, y) => row.map((value, x) => ({
        name: `${yLabels[y]} · ${xLabels[x]}`, value: [x, y, value],
      })));
      const axisLabel = {
        color: muted, fontSize: 12,
        formatter: (value: string) => value === 'Total' ? '{total|Total}' : value,
        rich: { total: { color: ink, fontWeight: 700 } },
      };
      return {
        ...common,
        grid: { left: 16, right: 24, top: 12, bottom: 56, containLabel: true },
        xAxis: {
          type: 'category', data: xLabels, axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
          axisLabel: { ...axisLabel, interval: 0, hideOverlap: true },
        },
        yAxis: {
          type: 'category', data: yLabels, axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
          axisLabel: { ...axisLabel, width: 112, overflow: 'truncate' },
        },
        visualMap: {
          show: true, min: 0, max: Math.max(1, ...matrix.flat()), orient: 'horizontal',
          left: 'center', bottom: 0, itemWidth: 9, itemHeight: 75, calculable: false, textStyle: { color: muted },
          inRange: { color: [surface, accent] },
        },
        series: [{
          type: 'heatmap', data: heatData,
          label: {
            show: true, color: ink, fontSize: 12,
            formatter: (params) => {
              const label = String(params.name ?? '');
              const value = number.format(Number((params.value as number[])[2]));
              return label.startsWith('Total ·') || label.endsWith(' · Total') ? `{total|${value}}` : value;
            },
            rich: { total: { color: ink, fontWeight: 700 } },
          },
          itemStyle: { borderWidth: 1, borderColor: surface },
        }],
      };
    }
    const maxLabelLength = Math.max(...chartValues.map(point => point.label.length));
    const horizontal = kind === 'stackedHorizontal' || (kind === 'bar' && maxLabelLength > 14);
    const categories = {
      type: 'category' as const, data: chartValues.map(point => point.label),
      axisTick: { show: false }, axisLine: { show: true, lineStyle: { color: line } },
      axisLabel: {
        color: muted, fontSize: 12, hideOverlap: true, margin: 10,
        width: horizontal ? (narrow ? 96 : 156) : 84, overflow: 'truncate' as const,
      },
    };
    const numeric = {
      type: 'value' as const, splitNumber: 4,
      axisLine: { show: true, lineStyle: { color: line } }, axisTick: { show: false },
      axisLabel: { color: muted, fontSize: 12, formatter: (value: number) => compact.format(value) },
      splitLine: { show: true, lineStyle: { color: theme.gridColor, type: 'solid' as const } },
    };
    const lineData = chartValues.map(point => ({ name: point.label, value: point.value }));
    const lastLabel = (index: number) => (params: { dataIndex: number }) =>
      params.dataIndex === index ? this.format(chartValues[index].value) : '';
    const segmentNames = Object.keys(chartValues[0].segments ?? {});
    const isStacked = stackedBars.includes(kind);
    const barSeries: BarSeriesOption[] = isStacked
      ? segmentNames.map((name, index) => ({
        type: 'bar' as const, name, stack: 'total',
        data: chartValues.map(point => ({ name: point.label, value: point.segments?.[name] ?? 0 })),
        itemStyle: { color: stateColors.get(name) ?? theme.palette[index] },
        label: { show: true, position: 'inside', fontSize: 11, color: '#fff', formatter: ({value}) => Number(value) ? compact.format(Number(value)) : '' },
        labelLayout: { hideOverlap: true },
      }))
      : [{
        type: 'bar' as const, data,
        barWidth: horizontal ? undefined : '60%',
        barMaxWidth: horizontal ? 34 : undefined,
        ...(multicolor ? { colorBy: 'data' as const } : { itemStyle: { color: accent } }),
        label: {
          show: true, position: horizontal ? 'right' as const : 'top' as const, color: ink, fontSize: 12,
          formatter: (params) => compact.format(Number(params.value)),
        },
      }];
    const lineSeries: LineSeriesOption = {
      type: 'line', data: lineData, smooth: false, showSymbol: true, symbol: 'circle',
      symbolSize: 5, lineStyle: { width: 2, color: accent },
      itemStyle: { color: accent },
      label: { show: true, position: 'top', align: 'right', color: ink, fontSize: 12, formatter: lastLabel(chartValues.length - 1) },
      areaStyle: kind === 'area' ? { color: accent, opacity: 0.2 } : undefined,
    };
    const zoom = timeSeries.includes(kind) && chartValues.length > 6;
    const legend = isStacked || kind === 'stackedArea' || kind === 'dual';
    const stackArea: LineSeriesOption[] = kind === 'stackedArea' ? segmentNames.map((name, index) => ({
      type: 'line', name, stack: 'total', showSymbol: false,
      data: chartValues.map(point => point.segments?.[name] ?? 0),
      itemStyle: { color: stateColors.get(name) ?? theme.palette[index] },
      areaStyle: { color: stateColors.get(name) ?? theme.palette[index], opacity: .38 },
    })) : [];
    if (isStacked) {
      // An invisible series anchors total labels on the extent of each visible stack.
      barSeries.push({ type: 'bar', stack: 'total', silent: true, tooltip: { show: false },
        data: chartValues.map(() => 0), itemStyle: { opacity: 0 },
        label: { show: true, position: horizontal ? 'right' : 'top', color: ink,
          formatter: ({dataIndex}) => compact.format(chartValues[dataIndex].value) } });
    }
    return {
      ...common,
      grid: {
        top: kind === 'dual' ? 36 : 22,
        bottom: 16 + (zoom ? 24 : 0) + (legend ? 26 : 0),
        left: 16,
        right: kind === 'dual' || horizontal ? 54 : 32,
        containLabel: true,
      },
      dataZoom: zoom ? [{ type: 'slider', height: 14, bottom: legend ? 28 : 4 }, { type: 'inside' }] : [],
      xAxis: horizontal ? numeric : categories,
      yAxis: horizontal ? { ...categories, inverse: true } : kind === 'dual'
        ? [
          { ...numeric, name: 't', nameGap: 10, nameTextStyle: { color: muted } },
          { ...numeric, name: '%', nameGap: 10, nameTextStyle: { color: muted }, max: 100, splitLine: { show: false } },
        ] : numeric,
      series: kind === 'dual' ? [
        { type: 'bar', name: 'Carga', data, barMaxWidth: 36 },
        { type: 'line', name: 'Puntualidad', data: chartValues.map(point => point.secondary ?? null), yAxisIndex: 1, connectNulls: false },
      ] : kind === 'bar' || isStacked ? barSeries : kind === 'stackedArea' ? stackArea : [lineSeries],
    };
  }

  describe(point: ChartPoint): string {
    const [first, second] = point.dimensions ?? [];
    switch (this.activeKind()) {
      case 'gantt': return `${dateLabel.format(first)} → ${dateLabel.format(second)}`;
      case 'scatter': return `${number.format(first)} días · ${this.format(second)}`;
      case 'radar': return radarLabels.map((label, index) => `${label}: ${number.format(point.dimensions?.[index] ?? 0)} %`).join('\n');
      default: return this.format(point.value);
    }
  }

  saveImage(): void {
    const image = this.exportImage();
    if (!image) return;
    const encoded = image.png.split(',')[1];
    if (!encoded) return;
    const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'image/png' });
    downloadFile({ blob, filename: 'naviport-' + this.activeKind() + '.png' });
  }
}
