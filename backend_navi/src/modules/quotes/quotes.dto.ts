import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
export type QuoteStatus = 'pendiente' | 'aprobada' | 'rechazada';

export class NewQuoteDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(100)
  origen: string;

  @Transform(trim) @IsString() @MinLength(2) @MaxLength(100)
  destino: string;

  @IsIn(['seco', 'refrigerado', 'especial'])
  tipo: string;

  @IsInt() @Min(1) @Max(500)
  cantidad: number;

  @Transform(trim) @IsOptional() @IsString() @MaxLength(600)
  detalle?: string;
}

export class QuoteDecisionDto {
  @IsIn(['aprobada', 'rechazada'])
  estado: Exclude<QuoteStatus, 'pendiente'>;

  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(400)
  mensaje: string;

  @ValidateIf((dto: QuoteDecisionDto) => dto.estado === 'aprobada' || dto.montoUSD !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10_000_000)
  montoUSD?: number;
}

export class SimulatedPaymentDto {
  @IsIn(['aprobado', 'rechazado'])
  resultado: 'aprobado' | 'rechazado';
}
