import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, ElementRef,
  inject, input, NgZone, output, signal, viewChild,
} from '@angular/core';
import { BarChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import type {
  BarSeriesOption, FunnelSeriesOption, GaugeSeriesOption, HeatmapSeriesOption,
  LineSeriesOption, PieSeriesOption,
} from 'echarts/charts';
import { GridComponent, TooltipComponent, VisualMapComponent, LegendComponent, TitleComponent } from 'echarts/components';
import type {
  GridComponentOption, TooltipComponentOption, VisualMapComponentOption,
  LegendComponentOption, TitleComponentOption,
} from 'echarts/components';
import { init, use } from 'echarts/core';
import type { ComposeOption, EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { WebTheme } from '../ui/web-theme';
import { naviportChartTheme } from './naviport-chart-theme';
import type { KpiVariant } from '../paneles/board-layout';

use([CanvasRenderer, BarChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart,
  GridComponent, TooltipComponent, VisualMapComponent, LegendComponent, TitleComponent]);

type ChartOption = ComposeOption<BarSeriesOption | FunnelSeriesOption | GaugeSeriesOption |
  HeatmapSeriesOption | LineSeriesOption | PieSeriesOption |
  GridComponentOption | TooltipComponentOption | VisualMapComponentOption |
  LegendComponentOption | TitleComponentOption>;

export interface ChartPoint { label: string; value: number; segments?: Record<string, number> }

const number = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('es-EC', { notation: 'compact', maximumFractionDigits: 1 });
const weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const targetMarkerWidth = 0.008;

@Component({
  selector: 'app-web-chart',
  templateUrl: './web-chart.component.html',
  styleUrl: './web-chart.component.scss',
})
export class WebChartComponent {
  readonly kind = input.required<string>();
  readonly points = input.required<readonly ChartPoint[]>();
  readonly kpiLabel = input('');
  readonly kpiVariant = input<KpiVariant>('trend');
  readonly target = input<number | null>(null);
  readonly unit = input('');
  readonly total = input<number | null>(null);
  readonly selectPoint = output<string>();
  readonly values = computed(() => this.points().filter(point => Number.isFinite(point.value)));
  readonly chartValues = computed(() => {
    const values = this.values();
    if (!['donut', 'pie'].includes(this.kind()) || values.length <= 5) return values;
    const rest = values.slice(4);
    return [...values.slice(0, 4), {
      label: 'Otros',
      value: rest.reduce((sum, point) => sum + point.value, 0),
    }];
  });
  readonly amount = computed(() => this.total() ?? this.values().reduce((sum, point) => sum + point.value, 0));
  readonly comparison = computed(() => {
    const points = this.values();
    const previous = points.at(-2);
    const last = points.at(-1);
    if (!previous || !last || previous.value === 0) return '';
    const change = 100 * (last.value - previous.value) / Math.abs(previous.value);
    return `${change > 0 ? '+' : ''}${number.format(change)} % · ${last.label} frente a ${previous.label}`;
  });
  readonly targetMet = computed(() => this.target() !== null && this.amount() >= (this.target() ?? 0));
  readonly showSparkline = computed(() => this.kind() !== 'kpi' || ['trend', 'target'].includes(this.kpiVariant()));

  private readonly plot = viewChild.required<ElementRef<HTMLDivElement>>('plot');
  private readonly chart = signal<EChartsType | null>(null);
  private readonly reducedMotion = signal(false);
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
      const resize = new ResizeObserver(() => {
        if (!element.clientWidth || !element.clientHeight) return;
        const chart = this.chart();
        if (chart) {
          chart.resize();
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
        resize.disconnect();
        motion.removeEventListener('change', updateMotion);
        this.chart()?.dispose();
      });
    }));
    afterRenderEffect(() => {
      const chart = this.chart();
      if (!chart) return;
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
    const kind = this.kind();
    const dark = this.theme.dark();
    const style = getComputedStyle(this.plot().nativeElement);
    const ink = style.getPropertyValue('--g-ink').trim();
    const muted = style.getPropertyValue('--g-muted').trim();
    const line = style.getPropertyValue('--g-line').trim();
    const surface = style.getPropertyValue('--g-white').trim();
    const theme = naviportChartTheme(dark);
    const accent = theme.palette[0];
    const isSpark = kind === 'kpi';
    const common: ChartOption = {
      animation: !this.reducedMotion(),
      animationDuration: theme.animationDuration,
      animationDurationUpdate: theme.animationDurationUpdate,
      color: theme.palette, textStyle: { ...theme.textStyle, color: ink },
      legend: { show: ['donut', 'pie', 'stacked'].includes(kind), type: 'scroll', bottom: 0,
        itemWidth: 8, itemHeight: 8, textStyle: { color: muted, fontSize: 13 }, pageTextStyle: { color: muted } },
      tooltip: {
        trigger: ['bar', 'stacked', 'line', 'area', 'kpi', 'heatmap'].includes(kind) ? 'axis' : 'item',
        renderMode: 'richText', confine: true, backgroundColor: surface, borderColor: line,
        borderWidth: 1, padding: [9, 12], textStyle: { color: ink, fontSize: 13, fontFamily: theme.textStyle.fontFamily },
        formatter: (params) => {
          const entries = Array.isArray(params) ? params : [params];
          const first = entries[0];
          const item = kind === 'gauge'
            ? values.at(-1)
            : kind === 'heatmap'
              ? values.find(point => point.label === first?.name)
              : chartValues[first?.dataIndex ?? 0];
          if (!item) return '';
          if (kind === 'stacked') {
            const details = entries.map(point => {
              const value = Number(Array.isArray(point.value) ? point.value[2] : point.value);
              return `${point.seriesName ?? ''}: ${this.format(value)}`;
            });
            const total = entries.reduce((sum, point) =>
              sum + Number(Array.isArray(point.value) ? point.value[2] : point.value), 0);
            return `${item.label}\n${details.join('\n')}\nTotal: ${this.format(total)}`;
          }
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
    const data = chartValues.map(point => ({ name: point.label, value: point.value }));
    if (kind === 'donut' || kind === 'pie') {
      return {
        ...common,
        title: kind === 'donut' ? {
          text: this.format(this.amount()), subtext: 'Total', left: 'center', top: '36%',
          textStyle: { color: ink, fontSize: 21, fontWeight: 600, fontFamily: theme.textStyle.fontFamily },
          subtextStyle: { color: muted, fontSize: 13, fontFamily: theme.textStyle.fontFamily },
        } : undefined,
        legend: {
          ...common.legend, show: true, bottom: 0, left: 'center',
          itemWidth: 8, itemHeight: 8,
        },
        series: [{
          type: 'pie',
          center: ['50%', kind === 'donut' ? '45%' : '43%'],
          radius: kind === 'pie' ? '58%' : ['50%', '70%'],
          data, stillShowZeroSum: false,
          label: { show: true, position: 'outside', formatter: '{d}%', color: ink, fontSize: 12 },
          labelLine: { show: true, length: 8, length2: 6, lineStyle: { color: muted, width: 1 } },
          itemStyle: { borderColor: surface, borderWidth: 1.5 },
          emphasis: { scale: false },
        }],
      };
    }
    if (kind === 'funnel') {
      const previous = (index: number) => index === 0 ? chartValues[0].value : chartValues[index - 1].value;
      return {
        ...common,
        grid: { top: 12, bottom: 28, left: 112, right: 20 },
        xAxis: {
          type: 'value', min: 0, splitNumber: 4,
          axisLabel: { color: muted, fontSize: 13, formatter: (value: number) => compact.format(value) },
          axisLine: { show: true, lineStyle: { color: line } }, axisTick: { show: false },
          splitLine: { show: true, lineStyle: { color: theme.gridColor, type: 'solid' } },
        },
        yAxis: {
          type: 'category', data: chartValues.map(point => point.label), inverse: true,
          axisLabel: { color: ink, fontSize: 13 }, axisTick: { show: false },
          axisLine: { show: true, lineStyle: { color: line } },
        },
        series: [{
          type: 'bar', data, barWidth: '60%',
          label: {
            show: true, position: 'inside', color: '#FFFFFF', fontSize: 12,
            formatter: (params) => {
              const index = params.dataIndex;
              const ratio = previous(index) > 0 ? chartValues[index].value / previous(index) * 100 : 0;
              return `${number.format(chartValues[index].value)} · ${number.format(ratio)}%`;
            },
          },
          itemStyle: { color: accent },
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
        center: ['50%', '72%'], radius: '94%', pointer: { show: false },
        progress: { show: true, width: 12, itemStyle: { color: accent } },
        axisLine: { lineStyle: { width: 12, color: [[1, line]] } },
        axisTick: { show: false }, splitNumber: 1, splitLine: { show: false },
        axisLabel: {
          show: true, distance: 14, color: muted, fontSize: 12,
          formatter: (value: number) => value === 0 || value === maximum ? compact.format(value) : '',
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
          center: ['50%', '72%'], radius: '94%', pointer: { show: false },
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
        grid: { left: 66, right: 44, top: 6, bottom: 30 },
        xAxis: {
          type: 'category', data: xLabels, axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
          axisLabel: { ...axisLabel, interval: 0 },
        },
        yAxis: {
          type: 'category', data: yLabels, axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
          axisLabel,
        },
        visualMap: {
          show: false, min: 0, max: Math.max(1, ...matrix.flat()),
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
    const horizontal = kind === 'bar' && maxLabelLength > 14;
    const categories = {
      type: 'category' as const, data: chartValues.map(point => point.label), show: !isSpark,
      axisTick: { show: false }, axisLine: { show: true, lineStyle: { color: line } },
      axisLabel: {
        color: muted, fontSize: 13, hideOverlap: true,
        width: horizontal ? 120 : 70, overflow: 'truncate' as const,
      },
    };
    const numeric = {
      type: 'value' as const, show: !isSpark, splitNumber: 4,
      axisLine: { show: true, lineStyle: { color: line } }, axisTick: { show: false },
      axisLabel: { color: muted, fontSize: 12, formatter: (value: number) => compact.format(value) },
      splitLine: { show: true, lineStyle: { color: theme.gridColor, type: 'solid' as const } },
    };
    const lineData = chartValues.map(point => ({ name: point.label, value: point.value }));
    const lastLabel = (index: number) => (params: { dataIndex: number }) =>
      params.dataIndex === index ? this.format(chartValues[index].value) : '';
    const barSeries: BarSeriesOption[] = kind === 'stacked'
      ? Object.keys(chartValues[0].segments ?? {}).slice(0, 4).map(name => ({
        type: 'bar' as const, name, stack: 'total',
        data: chartValues.map(point => ({ name: point.label, value: point.segments?.[name] ?? 0 })),
        itemStyle: { color: theme.palette[Math.min(Object.keys(chartValues[0].segments ?? {}).indexOf(name), 3)] },
      }))
      : [{
        type: 'bar' as const, data,
        barWidth: horizontal ? undefined : '60%',
        barMaxWidth: horizontal ? 34 : undefined,
        itemStyle: { color: accent },
        label: {
          show: true, position: horizontal ? 'right' as const : 'top' as const, color: ink, fontSize: 12,
          formatter: (params) => compact.format(Number(params.value)),
        },
      }];
    const lineSeries: LineSeriesOption = {
      type: 'line', data: lineData, smooth: false, showSymbol: true, symbol: 'circle',
      symbolSize: isSpark ? 3 : 5, lineStyle: { width: 2, color: accent },
      itemStyle: { color: accent },
      label: { show: true, position: 'top', color: ink, fontSize: 12, formatter: lastLabel(chartValues.length - 1) },
      areaStyle: kind === 'area' || isSpark ? { color: accent, opacity: 0.2 } : undefined,
    };
    return {
      ...common,
      grid: isSpark ? { top: 10, bottom: 8, left: 8, right: 8 }
        : { top: 28, bottom: 38, left: horizontal ? 128 : 48, right: 20 },
      xAxis: horizontal ? numeric : categories,
      yAxis: horizontal ? { ...categories, inverse: true } : numeric,
      series: kind === 'bar' ? barSeries : kind === 'stacked' ? barSeries : [lineSeries],
    };
  }
}
