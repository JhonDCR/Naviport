export type ReportPeriod = 'mes' | 'trimestre' | 'anio' | 'rango';

export interface MonthlyReport {
  mes: string;
  anio: number;
  ingresosUSD: number;
  costoOperativoUSD: number;
  puntualidad: number;
}

export interface RouteReport {
  ruta: string;
  toneladas: number;
  viajes: number;
}

export interface ReportData {
  periodo: ReportPeriod;
  desde?: string;
  hasta?: string;
  ingresosUSD: number;
  costoOperativoUSD: number;
  margenOperativoUSD: number;
  margenPorcentaje: number;
  viajesCompletados: number;
  puntualidad: number;
  evolucionIngresos: MonthlyReport[];
  cargaPorRuta: RouteReport[];
}

export interface CsvReport {
  filename: string;
  mimeType: string;
  totalRegistros: number;
  csvContent: string;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function isReportPeriod(value: unknown): value is ReportPeriod {
  return value === 'mes' || value === 'trimestre' || value === 'anio' || value === 'rango';
}

export function validReportDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isMonthlyReport(value: unknown): value is MonthlyReport {
  return isRecord(value)
    && typeof value['mes'] === 'string'
    && Number.isInteger(value['anio'])
    && isFiniteNumber(value['ingresosUSD'])
    && isFiniteNumber(value['costoOperativoUSD'])
    && isFiniteNumber(value['puntualidad']);
}

function isRouteReport(value: unknown): value is RouteReport {
  return isRecord(value)
    && typeof value['ruta'] === 'string'
    && isFiniteNumber(value['toneladas'])
    && isFiniteNumber(value['viajes']);
}

export function isReportData(value: unknown): value is ReportData {
  return isRecord(value)
    && isReportPeriod(value['periodo'])
    && isFiniteNumber(value['ingresosUSD'])
    && isFiniteNumber(value['costoOperativoUSD'])
    && isFiniteNumber(value['margenOperativoUSD'])
    && isFiniteNumber(value['margenPorcentaje'])
    && isFiniteNumber(value['viajesCompletados'])
    && isFiniteNumber(value['puntualidad'])
    && Array.isArray(value['evolucionIngresos'])
    && value['evolucionIngresos'].every(isMonthlyReport)
    && Array.isArray(value['cargaPorRuta'])
    && value['cargaPorRuta'].every(isRouteReport);
}

export function isCsvReport(value: unknown): value is CsvReport {
  return isRecord(value)
    && typeof value['filename'] === 'string'
    && typeof value['mimeType'] === 'string'
    && Number.isInteger(value['totalRegistros'])
    && typeof value['csvContent'] === 'string';
}
