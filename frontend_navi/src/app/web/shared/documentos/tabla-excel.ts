import { agregarHoja, crearLibro, guardarLibro, type Columna } from './hoja-excel';
import type { DownloadableFile } from '../ui/download-file';

interface Tabla {
  name: string;
  title: string;
  context: readonly (readonly [string, string])[];
  headers: readonly string[];
  rows: readonly (readonly (string | number | Date)[])[];
  filename: string;
}

const generado = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', dateStyle: 'long', timeStyle: 'short' });

/** «13 de diciembre de 2026, 10:30», en hora de Ecuador. */
export const generadoEl = (now = Date.now()): string => generado.format(now);

/** Libro de una sola hoja con título, contexto, encabezados con filtro y columnas a la medida del contenido. */
export async function tablaExcel({ name, title, context, headers, rows, filename }: Tabla): Promise<DownloadableFile> {
  const columns: Columna[] = headers.map((header, index) => {
    const numeric = rows.length > 0 && rows.every(row => typeof row[index] === 'number' || row[index] === '');
    const whole = rows.every(row => typeof row[index] !== 'number' || Number.isInteger(row[index]));
    const longest = Math.max(header.length, ...rows.map(row => String(row[index] ?? '').length));
    return { title: header, width: Math.min(40, Math.max(12, longest + 4)), align: numeric ? 'right' : 'left', format: numeric ? (whole ? '#,##0' : '#,##0.00') : undefined };
  });
  const workbook = await crearLibro();
  agregarHoja(workbook, { name, title, context, columns, rows, filter: rows.length > 0 });
  return guardarLibro(workbook, filename);
}
