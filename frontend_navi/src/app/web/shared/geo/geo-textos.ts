import { envolver } from './geo-math';
import type { Coordenada } from './geo.models';

// Hora de Guayaquil, como el resto de la web.
const zona = { timeZone: 'America/Guayaquil' } as const;
const fechaHora = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...zona });
const diaHora = new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', ...zona });
const soloDia = new Intl.DateTimeFormat('es-EC', { weekday: 'short', day: 'numeric', ...zona });
const corto = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', ...zona });
export const entero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });

const con = (formato: Intl.DateTimeFormat) => (valor: number | string | null): string => {
  const tiempo = typeof valor === 'string' ? Date.parse(valor) : valor;
  return tiempo !== null && Number.isFinite(tiempo) ? formato.format(tiempo) : 'Sin fecha';
};
export const fechaTexto = con(fechaHora);
export const diaHoraTexto = con(diaHora);
export const diaTexto = con(soloDia);
/** «hoy», «mañana» o «el sáb 2». */
export function cuandoTexto(valor: number, ahora: number): string {
  const dia = (t: number) => corto.format(t);
  return dia(valor) === dia(ahora) ? 'hoy' : dia(valor) === dia(ahora + 86_400_000) ? 'mañana' : `el ${soloDia.format(valor)}`;
}
export const diaMesTexto = con(corto);

/** «3 d 4 h», «5 h» o «20 min». */
export function duracion(horas: number): string {
  const minutos = Math.round(Math.abs(horas) * 60);
  if (minutos < 60) return `${minutos} min`;
  const totalHoras = Math.round(minutos / 60);
  const dias = Math.floor(totalHoras / 24);
  const resto = totalHoras % 24;
  return dias ? `${dias} d${resto ? ` ${resto} h` : ''}` : `${resto} h`;
}

export const haceCuanto = (momento: number, ahora: number): string => ahora - momento < 90_000 ? 'hace un momento' : `hace ${duracion((ahora - momento) / 3_600_000)}`;
export const metros = (valor: number): string => `${decimal.format(valor)} m`;

export function coordTexto([lng, lat]: Coordenada): string {
  const lon = envolver(lng);
  return `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'E' : 'O'}`;
}
