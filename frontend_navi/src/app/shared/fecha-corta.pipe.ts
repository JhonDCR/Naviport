import { Pipe, PipeTransform } from '@angular/core';

const formato = new Intl.DateTimeFormat('es-EC', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Guayaquil',
});
const formatoHora = new Intl.DateTimeFormat('es-EC', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'America/Guayaquil',
});

/**
 * Fecha corta en español y en hora de Guayaquil («21 dic 2026»), sin depender del idioma del navegador.
 * El `date` de Angular sin LOCALE_ID formatea en inglés («21 Dec 2026»).
 */
export function fechaCorta(valor: string | number | Date | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '';
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? '' : formato.format(fecha).replace(/\./g, '');
}

/** «21 dic 2026 · 18:03», con la misma fecha corta que la web y la hora de Guayaquil. */
export function fechaYHora(valor: string | number | Date | null | undefined): string {
  const fecha = fechaCorta(valor);
  return fecha && `${fecha} · ${formatoHora.format(valor instanceof Date ? valor : new Date(valor as string | number))}`;
}

@Pipe({ name: 'fechaCorta' })
export class FechaCortaPipe implements PipeTransform {
  transform(valor: string | number | Date | null | undefined): string {
    return fechaCorta(valor);
  }
}
