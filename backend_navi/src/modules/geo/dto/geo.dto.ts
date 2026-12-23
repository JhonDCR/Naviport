import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min,
  Validate, ValidatorConstraint, type ValidatorConstraintInterface,
} from 'class-validator';
import { esAnilloCerrado } from '../../../common/geo/wgs84';
import { PATRON_UNLOCODE } from '../../../database/schemas/puerto.schema';
import { imagenesLugar, tiposEventoGeo, tiposPuntoGeo, type ImagenLugar, type TipoPuntoGeo } from '../geo.schemas';

/** Anillo de polígono válido: pares [lng, lat] en rango y cerrado (el primer vértice se repite al final). */
@ValidatorConstraint({ name: 'anilloPoligono' })
export class AnilloPoligono implements ValidatorConstraintInterface {
  validate(valor: unknown): boolean {
    return esAnilloCerrado(valor);
  }

  defaultMessage(): string {
    return 'zona debe ser un anillo cerrado de pares [lng, lat] (de 4 a 201 vértices y al menos 3 distintos).';
  }
}

export class CreateGeoPuntoDto {
  @ApiProperty({ example: 'Terminal de Guayaquil' })
  @IsString() @Length(2, 80)
  nombre: string;

  @ApiPropertyOptional({ example: 'ECGYE', description: 'UN/LOCODE: 2 letras de país y 3 de lugar' })
  @IsOptional() @IsString() @Matches(PATRON_UNLOCODE, { message: 'El código UN/LOCODE tiene 5 caracteres, por ejemplo ECGYE.' })
  codigo?: string;

  @ApiProperty({ enum: tiposPuntoGeo })
  @IsIn(tiposPuntoGeo)
  tipo: TipoPuntoGeo;

  @ApiProperty({ example: -2.25 })
  @IsNumber() @Min(-90) @Max(90)
  lat: number;

  @ApiProperty({ example: -79.88 })
  @IsNumber() @Min(-180) @Max(180)
  lng: number;

  @ApiPropertyOptional({ example: 25, description: 'Radio de la geocerca en km (0 = sin geocerca)' })
  @IsOptional() @IsNumber() @Min(0) @Max(500)
  radioKm?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsString() @MaxLength(500)
  notas?: string;

  @ApiPropertyOptional({ enum: imagenesLugar, description: 'Ilustración de referencia del lugar (archivo local del frontend)' })
  @IsOptional() @IsIn(imagenesLugar)
  imagen?: ImagenLugar;

  @ApiPropertyOptional({
    description: 'Geocerca poligonal: anillo cerrado [[lng, lat], …]; null la elimina y vuelve al círculo de radioKm',
    example: [[-80, -3], [-79, -3], [-79.5, -2], [-80, -3]],
  })
  @IsOptional() @IsArray() @ArrayMinSize(4) @ArrayMaxSize(201) @Validate(AnilloPoligono)
  zona?: number[][] | null;
}

export class UpdateGeoPuntoDto extends PartialType(CreateGeoPuntoDto) {}

/** Última posición de un viaje (telemetría o simulador). */
export class PosicionBuqueDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90)
  lat: number;

  @ApiProperty() @IsNumber() @Min(-180) @Max(180)
  lng: number;

  @ApiProperty({ description: 'Rumbo en grados (0-360)' })
  @IsNumber() @Min(0) @Max(360)
  rumbo: number;

  @ApiProperty() @IsNumber() @Min(0) @Max(60)
  velocidadNudos: number;

  @ApiPropertyOptional({ description: 'Avance de la ruta entre 0 y 1' })
  @IsOptional() @IsNumber() @Min(0) @Max(1)
  avance?: number;

  @ApiPropertyOptional()
  @IsOptional() @IsBoolean()
  simulado?: boolean;
}

export class EventoGeocercaDto {
  @ApiProperty({ enum: ['geocerca_entrada', 'geocerca_salida', 'desvio'] })
  @IsIn(['geocerca_entrada', 'geocerca_salida', 'desvio'])
  tipo: 'geocerca_entrada' | 'geocerca_salida' | 'desvio';

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40)
  puntoId?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40)
  viajeId?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200)
  detalle?: string;

  @ApiProperty() @IsNumber() @Min(-90) @Max(90)
  lat: number;

  @ApiProperty() @IsNumber() @Min(-180) @Max(180)
  lng: number;
}

/** Filtros de la auditoría geográfica. */
export class ListarEventosQueryDto {
  @ApiPropertyOptional({ description: 'Máximo de eventos (1-200)', default: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200)
  limite?: number;

  @ApiPropertyOptional({ description: `Tipos separados por coma: ${tiposEventoGeo.join(', ')}`, example: 'desvio,geocerca_entrada' })
  @IsOptional() @IsString() @Matches(new RegExp(`^(${tiposEventoGeo.join('|')})(,(${tiposEventoGeo.join('|')}))*$`), {
    message: `tipos admite: ${tiposEventoGeo.join(', ')} (separados por coma).`,
  })
  tipos?: string;

  @ApiPropertyOptional({ description: 'Solo eventos de este viaje' })
  @IsOptional() @IsString() @Matches(/^[A-Za-z0-9_-]{1,40}$/, { message: 'Identificador de viaje no válido.' })
  viajeId?: string;

  @ApiPropertyOptional({ description: 'Solo eventos desde esta fecha (ISO 8601)', example: '2026-12-01T00:00:00.000Z' })
  @IsOptional() @IsISO8601()
  desde?: string;
}

/** `w,s,e,n` en grados WGS84 (oeste, sur, este, norte). Si oeste > este, el encuadre cruza el antimeridiano. */
const NUM = '-?\\d{1,3}(?:\\.\\d+)?';
export const PATRON_BBOX = new RegExp(`^${NUM},${NUM},${NUM},${NUM}$`);

/** Filtros opcionales de `GET /geo/flota`. Sin ellos la respuesta es la misma de siempre (toda la flota). */
export class FlotaQueryDto {
  @ApiPropertyOptional({ description: 'Encuadre w,s,e,n (WGS84). Solo buques dentro.', example: '-120,-10,-60,30' })
  @IsOptional() @IsString() @Matches(PATRON_BBOX, { message: 'bbox debe ser w,s,e,n en grados, por ejemplo -120,-10,-60,30.' })
  bbox?: string;

  @ApiPropertyOptional({ description: 'Solo posiciones actualizadas después de esta fecha (ISO 8601): consulta incremental' })
  @IsOptional() @IsISO8601()
  desde?: string;
}

/** Rango y tamaño del historial de un viaje. */
export class HistorialQueryDto {
  @ApiPropertyOptional({ description: 'Desde (ISO 8601)' })
  @IsOptional() @IsISO8601()
  desde?: string;

  @ApiPropertyOptional({ description: 'Hasta (ISO 8601)' })
  @IsOptional() @IsISO8601()
  hasta?: string;

  @ApiPropertyOptional({ description: 'Máximo de puntos (1-2000); devuelve los más recientes', default: 500 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2000)
  limite?: number;
}

export const ventanasCalor = [1, 7, 30, 90] as const;
export type VentanaCalor = (typeof ventanasCalor)[number];

/** Ventana del mapa de calor; valores fijos para que la caché de Redis sea acotada e invalidable. */
export class CalorQueryDto {
  @ApiPropertyOptional({ enum: ventanasCalor, default: 30, description: 'Días hacia atrás' })
  @IsOptional() @Type(() => Number) @IsIn(ventanasCalor)
  dias?: VentanaCalor;
}
