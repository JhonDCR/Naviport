export type ResultadoCompartir = 'compartido' | 'copiado' | 'cancelado' | 'fallo';

/** Abre el menú de compartir del teléfono; donde no existe, deja el texto copiado para pegarlo. */
export async function compartirTexto(titulo: string, texto: string): Promise<ResultadoCompartir> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: titulo, text: texto });
      return 'compartido';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelado';
    }
  }
  try {
    await navigator.clipboard.writeText(texto);
    return 'copiado';
  } catch {
    return 'fallo';
  }
}

/** Evento de todo el día en Google Calendar; `dia` son días desde 1970, como en `llegada.ts`. */
export function enlaceCalendario(titulo: string, dia: number, detalle: string, lugar: string): string {
  const fecha = (d: number) => new Date(d * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
  const datos = new URLSearchParams({ action: 'TEMPLATE', text: titulo, dates: `${fecha(dia)}/${fecha(dia + 1)}`, details: detalle, location: lugar });
  return `https://calendar.google.com/calendar/render?${datos}`;
}
