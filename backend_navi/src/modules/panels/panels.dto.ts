import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BadRequestException } from '@nestjs/common';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const tripMetrics = [
  'trips', 'tonnes', 'containers', 'ontime', 'occupancy', 'routes', 'states',
  'activeTrips', 'monthTonnes', 'estimatedRevenue', 'estimatedMargin',
];
const sourceMetrics = [
  'fleet', 'ports', 'cargo', 'alerts', 'incidents', 'quotes', 'revenue',
  'maintenance', 'customs', 'scans', 'shifts', 'operators', 'customers',
];
const metrics = [...tripMetrics, ...sourceMetrics];
const basicMetrics = metrics.slice(0, 3);
const kpiMetrics = [...tripMetrics.slice(0, 5), ...tripMetrics.slice(7), ...sourceMetrics];
const kpiVariants = ['card', 'trend', 'target', 'status', 'group'];
const maxGroupMetrics = 3;
const specificMetrics: Record<string, string[]> = {
  map: ['trips'], gauge: ['occupancy', 'ontime'], funnel: basicMetrics, stacked: basicMetrics,
  pie: ['states', 'routes', ...basicMetrics], donut: ['states', 'routes', ...basicMetrics],
  kpi: kpiMetrics,
  line: [...tripMetrics, 'revenue'], area: [...tripMetrics, 'revenue'],
  stackedHorizontal: basicMetrics, stackedArea: basicMetrics,
  table: ['trips', 'alerts'],
  dual: ['estimatedRevenue'], scatter: ['tonnes'], radar: ['routes'], gantt: ['trips'],
  rose: ['states', 'routes', ...basicMetrics],
};

export class PanelWidgetDto {
  @Matches(uuid) id: string;
  @IsIn(['kpi', 'line', 'area', 'bar', 'stacked', 'pie', 'donut', 'funnel', 'heatmap', 'gauge', 'table', 'map',
    'stackedHorizontal', 'stackedArea', 'dual', 'rose', 'radar', 'scatter', 'gantt']) kind: string;
  @IsIn(metrics) metric: string;
  @IsIn(['all', '30', '90']) period: string;
  @IsOptional() @Matches(/^#[0-9a-f]{6}$/i) color?: string;
  @IsInt() @IsIn([2, 3, 4, 6, 8, 12]) width: number;
  @IsIn(['compact', 'normal', 'tall']) height: string;
  @IsOptional() @IsIn(kpiVariants) kpiVariant?: string;
  @IsOptional() @IsNumber() @Min(0) target?: number | null;
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(maxGroupMetrics) @ArrayUnique()
  @IsIn(metrics, { each: true }) groupMetrics?: string[];
}

export class PanelDto {
  @Matches(uuid) id: string;
  @IsString() @Matches(/\S/) @MaxLength(64) name: string;
  @IsIn(['operation', 'fleet', 'commercial', 'executive', 'capacity', 'routes', 'empty']) template: string;
  @IsArray() @ArrayMaxSize(40) @ArrayUnique((item?: PanelWidgetDto) => item?.id)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PanelWidgetDto) widgets: PanelWidgetDto[];
}

export class LayoutDto {
  @Matches(uuid) active: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ArrayUnique((item?: PanelDto) => item?.id)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PanelDto) boards: PanelDto[];
}

export class PublicationDto {
  @IsString() @MaxLength(254) @Matches(/^(?:\*|[^\s@]+@[^\s@]+\.[^\s@]+)$/) recipient: string;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => PanelDto) snapshot?: PanelDto;
}

export function validateLayout(layout: LayoutDto): void {
  if (!layout.boards.some(board => board.id === layout.active)) throw new BadRequestException('El panel activo no existe');
  for (const board of layout.boards) {
    if (board.widgets.some(widget => !(specificMetrics[widget.kind] ?? tripMetrics).includes(widget.metric))) {
      throw new BadRequestException('La métrica no es compatible con el widget');
    }
    if (board.widgets.some(widget => widget.kind === 'kpi'
      && widget.groupMetrics?.some(metric => !specificMetrics.kpi.includes(metric)))) {
      throw new BadRequestException('La métrica del grupo no es compatible con el KPI');
    }
  }
}
