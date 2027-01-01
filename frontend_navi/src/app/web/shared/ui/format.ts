import { fechaCorta } from '../../../shared/fecha-corta.pipe';

/** Formatos únicos de la web: español de Ecuador (coma decimal) y hora de Guayaquil. */
const locale = 'es-EC';
const timeZone = 'America/Guayaquil';
const dayMs = 86_400_000;
/** Ecuador continental: UTC−5 todo el año. */
const ecuadorOffsetMs = 5 * 3_600_000;
const missing = '—';

const numberFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
const moneyFormat = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
const dateTimeFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
const longDateFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone });
const timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });

type Moment = string | number | Date | null | undefined;

function milliseconds(value: Moment): number | null {
  const time = value instanceof Date ? value.getTime() : typeof value === 'number' ? value : Date.parse(value ?? '');
  return Number.isFinite(time) ? time : null;
}

const numeric = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value);

export const formatNumber = (value: number | null | undefined): string => numeric(value) ? numberFormat.format(value) : missing;
export const formatPercent = (value: number | null | undefined): string => numeric(value) ? `${numberFormat.format(value)} %` : missing;
export const formatTonnes = (value: number | null | undefined): string => numeric(value) ? `${numberFormat.format(value)} t` : missing;
export const formatMoney = (value: number | null | undefined): string => numeric(value) ? moneyFormat.format(value) : missing;

/** «9 dic 2026»: la misma fecha corta que la app móvil (`shared/fecha-corta.pipe`). */
export function formatDate(value: Moment): string {
  const time = milliseconds(value);
  return time === null ? missing : fechaCorta(time);
}

/** «9 dic 2026, 14:05». */
export function formatDateTime(value: Moment): string {
  const time = milliseconds(value);
  return time === null ? missing : dateTimeFormat.format(time);
}

/** «Miércoles, 9 de diciembre». */
export function formatLongDate(value: Moment): string {
  const time = milliseconds(value);
  if (time === null) return missing;
  const text = longDateFormat.format(time);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

export function formatTime(value: Moment): string {
  const time = milliseconds(value);
  return time === null ? missing : timeFormat.format(time);
}

/** Días de calendario (hora de Ecuador) desde hoy: negativo si ya pasó. */
export function daysFromToday(value: number, now = Date.now()): number {
  return Math.floor((value - ecuadorOffsetMs) / dayMs) - Math.floor((now - ecuadorOffsetMs) / dayMs);
}

/** «hoy», «mañana», «en 3 días», «hace 7 días». */
export function relativeDay(value: Moment, now = Date.now()): string {
  const time = milliseconds(value);
  if (time === null) return missing;
  const days = daysFromToday(time, now);
  if (days === 0) return 'hoy';
  if (days === 1) return 'mañana';
  if (days === -1) return 'ayer';
  return days > 0 ? `en ${days} días` : `hace ${-days} días`;
}

/** Los puertos guardan el país con su código de tres letras o con su nombre; en pantalla siempre se lee el nombre. */
const countries: Record<string, string> = {
  CHN: 'China', USA: 'Estados Unidos', ECU: 'Ecuador', PAN: 'Panamá', PER: 'Perú', COL: 'Colombia', MEX: 'México', CRI: 'Costa Rica', CHL: 'Chile',
};
export const countryName = (value: string): string => countries[value.trim().toUpperCase()] ?? value;

export const plural = (count: number, one: string, many: string): string => `${formatNumber(count)} ${count === 1 ? one : many}`;

/** Valor de un `<input type="datetime-local">` en hora de Ecuador. */
export function toDateTimeInput(value: Moment): string {
  const time = milliseconds(value);
  return time === null ? '' : new Date(time - ecuadorOffsetMs).toISOString().slice(0, 16);
}

/** Fecha ISO de un `<input type="datetime-local">` en hora de Ecuador; `null` si no es válida. */
export function fromDateTimeInput(value: string): string | null {
  const time = Date.parse(value + '-05:00');
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

/** «sello_roto» → «Sello roto». */
export function sentence(value: string): string {
  const text = value.replaceAll('_', ' ');
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** «Hace 5 min», «Hace 3 h», «Ayer» o la fecha. */
export function timeAgo(value: Moment, now = Date.now()): string {
  const time = milliseconds(value);
  if (time === null) return '';
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const day = formatDate(time);
  if (day === formatDate(now)) return `Hace ${Math.floor(minutes / 60)} h`;
  return day === formatDate(now - dayMs) ? 'Ayer' : day;
}

/** «2026-12-31» en hora de Ecuador, para nombrar archivos: por la noche, en UTC ya es mañana. */
export const fileDay = (now = Date.now()): string => new Date(now - ecuadorOffsetMs).toISOString().slice(0, 10);
