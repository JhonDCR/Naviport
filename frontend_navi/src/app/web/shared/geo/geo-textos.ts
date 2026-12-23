import { envolver } from './geo-math';
import type { Coordenada } from './geo.models';

// Hora de Guayaquil, como el resto de la web (sin zona usaba la del navegador).
export const fechaHora = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' });
export const entero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 });

export function horasTexto(horas: number): string {
  if (horas < 1) return `${Math.round(horas * 60)} min`;
  const dias = Math.floor(horas / 24);
  const resto = Math.round(horas % 24);
  return dias ? `${dias} d ${resto} h` : `${resto} h`;
}

export function coordTexto([lng, lat]: Coordenada): string {
  const lon = envolver(lng);
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'O'}`;
}

export function fechaTexto(valor: string): string {
  const tiempo = Date.parse(valor);
  return Number.isFinite(tiempo) ? fechaHora.format(tiempo) : '—';
}

/** Texto seguro para insertarlo en el HTML de un marcador o una ficha. */
export function escapar(texto: string): string {
  return texto.replace(/[&<>"']/gu, caracter => `&#${caracter.charCodeAt(0)};`);
}
