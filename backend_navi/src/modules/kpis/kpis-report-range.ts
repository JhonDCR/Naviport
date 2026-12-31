import { BadRequestException } from '@nestjs/common';

const millisecondsPerDay = 86_400_000;
export const ecuadorOffsetMs = 5 * 3_600_000;
export interface ReportRange {
  desde: string;
  hasta: string;
  start: Date;
  endExclusive: Date;
}

function dateAtMidnight(value: unknown): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) {
    throw new BadRequestException('Indica desde y hasta con formato AAAA-MM-DD.');
  }
  const utc = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(utc.getTime()) || utc.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('El rango contiene una fecha inválida.');
  }
  return new Date(utc.getTime() + ecuadorOffsetMs);
}

export function reportRange(desde: string, hasta: string): ReportRange {
  const start = dateAtMidnight(desde);
  const last = dateAtMidnight(hasta);
  if (last < start) throw new BadRequestException('La fecha final debe ser igual o posterior a la inicial.');
  return { desde, hasta, start, endExclusive: new Date(last.getTime() + millisecondsPerDay) };
}
