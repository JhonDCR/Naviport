import {
  afterNextRender, afterRenderEffect, Component, computed, DestroyRef, ElementRef,
  inject, input, NgZone, output, signal, viewChild,
} from '@angular/core';
import { BarChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import type {
  BarSeriesOption, FunnelSeriesOption, GaugeSeriesOption, HeatmapSeriesOption,
  LineSeriesOption, PieSeriesOption,
} from 'echarts/charts';
import { GridComponent, TooltipComponent, VisualMapComponent, LegendComponent } from 'echarts/components';
import type { GridComponentOption, TooltipComponentOption, VisualMapComponentOption, LegendComponentOption } from 'echarts/components';
import { init, use } from 'echarts/core';
import type { ComposeOption, EChartsType } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { WebTheme } from '../ui/web-theme';
import { naviportChartTheme } from './naviport-chart-theme';

use([CanvasRenderer, BarChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart,
  GridComponent, TooltipComponent, VisualMapComponent, LegendComponent]);

type ChartOption = ComposeOption<BarSeriesOption | FunnelSeriesOption | GaugeSeriesOption |
  HeatmapSeriesOption | LineSeriesOption | PieSeriesOption |
  GridComponentOption | TooltipComponentOption | VisualMapComponentOption | LegendComponentOption>;

export interface ChartPoint { label: string; value: number; colorToken?: `--${string}`; segments?: Record<string, number> }

const number = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('es-EC', { notation: 'compact', maximumFractionDigits: 1 });
const weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

@Component({
  selector: 'app-web-chart',
  templateUrl: './web-chart.component.html',
  styleUrl: './web-chart.component.scss',
})
export class WebChartComponent {
  readonly kind = input.required<string>();
  readonly points = input.required<readonly ChartPoint[]>();
  readonly color = input('#005cff');
  readonly unit = input('');
  readonly total = input<number | null>(null);
  readonly selectPoint = output<string>();
  readonly values = computed(() => this.points().filter(point => Number.isFinite(point.value)));
  readonly amount = computed(() => this.total() ?? this.values().reduce((sum, point) => sum + point.value, 0));
  readonly comparison = computed(() => {
    const points = this.values();
    const previous = points.at(-2);
    const last = points.at(-1);
    if (!previous || !last || previous.value === 0) return '';
    const change = 100 * (last.value - previous.value) / Math.abs(previous.value);
    return `${change > 0 ? '+' : ''}${number.format(change)} % · ${last.label} frente a ${previous.label}`;
  });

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
          const point = this.kind() === 'gauge' ? this.values().at(-1) : this.values()[event.dataIndex];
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

  private options(): ChartOption {
    const values = this.values();
    const kind = this.kind();
    const dark = this.theme.dark();
    const style = getComputedStyle(this.plot().nativeElement);
    const ink = style.getPropertyValue('--g-ink').trim();
    const muted = style.getPropertyValue('--g-muted').trim();
    const line = style.getPropertyValue('--g-line').trim();
    const surface = style.getPropertyValue('--g-white').trim();
    const accent = dark && this.color() === '#005cff' ? style.getPropertyValue('--web-link').trim() : this.color();
    const theme = naviportChartTheme(dark, accent);
    const common: ChartOption = {
      animation: !this.reducedMotion(), animationDuration: theme.animationDuration, animationDurationUpdate: theme.animationDurationUpdate,
      color: theme.palette, textStyle: { ...theme.textStyle, color: ink },
      legend: { show: ['donut', 'pie', 'stacked'].includes(kind), type: 'scroll', bottom: 0,
        itemWidth: 8, itemHeight: 8, textStyle: { color: muted, fontSize: 10 }, pageTextStyle: { color: muted } },
      tooltip: {
        trigger: 'item', renderMode: 'richText', confine: true, backgroundColor: surface,
        borderColor: line, textStyle: { color: ink, fontSize: 12 },
        formatter: (params) => {
          const point = Array.isArray(params) ? params[0] : params;
          const item = kind === 'gauge' ? values.at(-1) : values[point.dataIndex];
          const value = kind === 'stacked' && item ? item.segments?.[point.seriesName ?? ''] ?? item.value : item?.value;
          return item && value !== undefined ? `${item.label}\n${this.format(value)}` : '';
        },
      },
    };
    if (!values.length) return common;
    const data = values.map(point => {
      const color = point.colorToken && style.getPropertyValue(point.colorToken).trim();
      return { name: point.label, value: point.value, itemStyle: color ? { color } : undefined };
    });
    if (kind === 'donut' || kind === 'pie') {
      return { ...common, series: [{
        type: 'pie', center: ['50%', '44%'], radius: kind === 'pie' ? '66%' : ['44%', '68%'], data,
        stillShowZeroSum: false, label: { show: false },
        itemStyle: { borderColor: surface, borderWidth: 2 },
        emphasis: { scaleSize: 4 },
      }] };
    }
    if (kind === 'funnel') {
      return { ...common, series: [{
        type: 'funnel', sort: 'none', data, top: 8, bottom: 8, left: '6%', width: '68%',
        gap: 3, label: { position: 'right', color: ink, fontSize: 11 },
        labelLine: { length: 4 }, itemStyle: { borderColor: surface },
      }] };
    }
    if (kind === 'gauge') {
      const last = values[values.length - 1];
      const maximum = this.unit() === '%' ? 100 : Math.max(1, ...values.map(point => point.value));
      return { ...common, series: [{
        type: 'gauge', startAngle: 180, endAngle: 0, min: 0, max: maximum,
        center: ['50%', '73%'], radius: '98%', pointer: { show: false },
        progress: { show: true, width: 12, itemStyle: { color: accent } },
        axisLine: { lineStyle: { width: 12, color: [[1, line]] } },
        axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
        title: { show: false }, detail: {
          offsetCenter: [0, '-20%'], formatter: (value: number) => this.format(value),
          fontSize: 21, color: ink, valueAnimation: !this.reducedMotion(),
        }, data: [{ name: last.label, value: last.value }],
      }] };
    }
    if (kind === 'heatmap') {
      const cells = values.map(point => point.label.split(' · '));
      const rows = [...new Set(cells.map(cell => cell[0]))];
      const columns = cells.every(cell => weekdays.includes(cell[1]))
        ? weekdays : [...new Set(cells.map(cell => cell[1] || 'Total'))];
      return { ...common, grid: { left: 60, right: 10, top: 6, bottom: 25 },
        xAxis: { type: 'category', data: columns, axisTick: { show: false }, axisLabel: { color: muted } },
        yAxis: { type: 'category', data: rows, axisLabel: { color: muted, fontSize: 10 } },
        visualMap: { show: false, min: 0, max: Math.max(1, ...values.map(point => point.value)),
          inRange: { color: [surface, accent] } },
        series: [{ type: 'heatmap', data: cells.map((cell, index) => [
          columns.indexOf(cell[1] || 'Total'), rows.indexOf(cell[0]), values[index].value,
        ]), itemStyle: { borderWidth: 1, borderColor: line } }],
      };
    }
    const horizontal = kind === 'bar' || kind === 'stacked';
    const spark = kind === 'kpi';
    const categories = {
      type: 'category' as const, data: values.map(point => point.label), show: !spark,
      axisTick: { show: false }, axisLine: { lineStyle: { color: line } },
      axisLabel: { color: muted, fontSize: 10, hideOverlap: true,
        width: horizontal ? 106 : 58, overflow: 'truncate' as const },
    };
    const numeric = {
      type: 'value' as const, show: !spark, splitNumber: 3, axisLabel: { color: muted, fontSize: 10,
        formatter: (value: number) => compact.format(value) }, splitLine: { lineStyle: { color: line, opacity: 0.4, type: 'dashed' as const } },
    };
    return { ...common,
      grid: spark ? { top: 5, bottom: 5, left: 6, right: 6 }
        : { top: 12, bottom: 30, left: horizontal ? 112 : 42, right: 14 },
      xAxis: horizontal ? numeric : categories,
      yAxis: horizontal ? { ...categories, inverse: true } : numeric,
      series: kind === 'stacked' ? Object.keys(values[0].segments ?? {}).map(name => ({
        type: 'bar' as const, name, stack: 'total', barMaxWidth: 18,
        data: values.map(point => ({ name: point.label, value: point.segments?.[name] ?? 0 })),
        itemStyle: { borderRadius: 3 },
      })) : horizontal ? [{ type: 'bar', data, barMaxWidth: 18, itemStyle: { borderRadius: [0, 5, 5, 0] } }]
        : [{ type: 'line', data, smooth: 0.25, showSymbol: false, symbolSize: spark ? 4 : 7, lineStyle: { width: 2.5 },
          areaStyle: kind === 'area' || spark ? { color: {
            type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: accent }, { offset: 1, color: surface }],
          }, opacity: 0.3 } : undefined }],
    };
  }
}
