import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsUrl,
  ValidateIf,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { BadRequestException } from '@nestjs/common';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const tripMetrics = ['trips', 'tonnes', 'containers', 'ontime', 'occupancy', 'routes', 'states'];
const sourceMetrics = ['fleet', 'ports', 'cargo', 'alerts', 'incidents', 'quotes', 'revenue'];
const metrics = [...tripMetrics, ...sourceMetrics];
const basicMetrics = metrics.slice(0, 3);
const kpiVariants = ['card', 'trend', 'target', 'status', 'group'];
const maxGroupMetrics = 3;
/** Filas de la cuadrícula del lienzo que puede ocupar un tablero (40 widgets de la altura mayor caben de sobra). */
const maxGridRow = 999;
const specificMetrics: Record<string, string[]> = {
  image: ['trips'], map: ['trips'], gauge: ['occupancy', 'ontime'], funnel: basicMetrics, stacked: basicMetrics,
  pie: ['states', 'routes', ...basicMetrics], donut: ['states', 'routes', ...basicMetrics],
  kpi: [...tripMetrics.slice(0, 5), ...sourceMetrics],
  line: [...tripMetrics, 'revenue'], area: [...tripMetrics, 'revenue'],
  stackedHorizontal: basicMetrics, stackedArea: basicMetrics,
  dual: ['tonnes'], scatter: ['tonnes'], radar: ['routes'], gantt: ['trips'],
  rose: ['states', 'routes', ...basicMetrics],
};

export class PanelWidgetDto {
  @Matches(uuid) id: string;
  @IsIn(['kpi', 'line', 'area', 'bar', 'stacked', 'pie', 'donut', 'funnel', 'heatmap', 'gauge', 'table', 'map',
    'stackedHorizontal', 'stackedArea', 'dual', 'rose', 'radar', 'scatter', 'gantt', 'image']) kind: string;
  @ValidateIf((widget: PanelWidgetDto) => widget.kind === 'image' || widget.imageUrl !== undefined)
  @IsUrl({ protocols: ['https'], require_protocol: true, disallow_auth: true, require_tld: false })
  @MaxLength(2048) imageUrl?: string;
  @IsIn(metrics) metric: string;
  @IsIn(['all', '30', '90']) period: string;
  /** Título propio del widget; sin él se muestra el nombre de la métrica. */
  @IsOptional() @IsString() @MaxLength(60) title?: string;
  @IsOptional() @Matches(/^#[0-9a-f]{6}$/i) color?: string;
  /** `multi`: un color por elemento de la gráfica. */
  @IsOptional() @IsIn(['multi']) palette?: string;
  /** Capa de fondo del mapa. */
  @IsOptional() @IsIn(['gray', 'standard', 'dark', 'topo', 'satellite']) mapStyle?: string;
  @IsOptional() @IsIn(['muted', 'accent']) background?: string;
  @IsInt() @IsIn([2, 3, 4, 6, 8, 12]) width: number;
  @IsIn(['compact', 'normal', 'tall']) height: string;
  /** Columna (0–11) y fila de la esquina superior izquierda en el lienzo. Opcionales: sin ellas se ubica por orden. */
  @IsOptional() @IsInt() @Min(0) @Max(11) x?: number;
  @IsOptional() @IsInt() @Min(0) @Max(maxGridRow) y?: number;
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
    if (board.widgets.some(widget => (widget.x === undefined) !== (widget.y === undefined)
      || (widget.x !== undefined && widget.x + widget.width > 12))) {
      throw new BadRequestException('La posición del widget no cabe en el lienzo');
    }
    if (board.widgets.some(widget => widget.kind === 'kpi'
      && widget.groupMetrics?.some(metric => !specificMetrics.kpi.includes(metric)))) {
      throw new BadRequestException('La métrica del grupo no es compatible con el KPI');
    }
  }
}
