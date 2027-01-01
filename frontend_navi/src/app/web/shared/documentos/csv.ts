import type { DownloadableFile } from '../ui/download-file';

/** Encabezados del servicio tal como se leen en la hoja; los demás se dejan igual. */
const headers: Record<string, string> = {
  Codigo: 'Viaje', LlegadaEstimada: 'Llegada prevista', IngresosUSD: 'Ingresos (USD)', CostoOperativoUSD: 'Costos (USD)', MargenUSD: 'Ganancia (USD)',
  CapacidadToneladas: 'Capacidad (t)', Capitan: 'Capitán', EstadoOperativo: 'Estado operativo', RutaActiva: 'Ruta activa',
};
const stateHeaders = new Set(['Estado', 'EstadoOperativo']);
const isoDate = /^\d{4}-\d{2}-\d{2}T/;
const decimal = /^-?\d+\.\d+$/;
const dateFormat = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: '2-digit', month: '2-digit', year: 'numeric' });

function parse(text: string): string[][] {
  const rows: string[][] = [[]];
  let value = '';
  let quoted = false;
  const push = () => {
    rows[rows.length - 1].push(value);
    value = '';
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') value += char;
      else if (text[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') push();
    else if (char === '\n') { push(); rows.push([]); }
    else if (char !== '\r') value += char;
  }
  push();
  return rows.filter(row => row.length > 1 || row[0]);
}

function cell(header: string, value: string): string {
  if (isoDate.test(value) && Number.isFinite(Date.parse(value))) return dateFormat.format(new Date(value));
  if (decimal.test(value)) return value.replace('.', ',');
  if (stateHeaders.has(header)) return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ');
  return value;
}

/** Texto que Excel ejecutaría como fórmula: se antepone un apóstrofo. */
const safe = (value: string): string => /^(?:[=+@]|-\D)/.test(value) ? `'${value}` : value;
const quote = (value: string): string => /[";\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

/**
 * CSV del servicio preparado para abrirse con doble clic en Excel en español:
 * separado por «;», con encabezados legibles, fechas dd/mm/aaaa y coma decimal.
 */
export function csvLegible(content: string): string {
  const [header = [], ...rows] = parse(content);
  return [header.map(name => headers[name] ?? name), ...rows.map(row => row.map((value, index) => safe(cell(header[index] ?? '', value))))]
    .map(row => row.map(quote).join(';')).join('\r\n');
}

/** Tabla del CSV del servicio con encabezados legibles, números reales y fechas dd/mm/aaaa, para llevarla a Excel. */
export function csvTabla(content: string): { headers: string[]; rows: (string | number)[][] } {
  const [header = [], ...rows] = parse(content);
  return {
    headers: header.map(name => headers[name] ?? name),
    rows: rows.map(row => header.map((name, index) => {
      const value = row[index] ?? '';
      // El IMO es un código: como número perdería la alineación y el filtro de texto.
      return name.toLowerCase() !== 'imo' && /^-?\d+(?:\.\d+)?$/.test(value) ? Number(value) : cell(name, value);
    })),
  };
}

export function csvFile(content: string, filename: string): DownloadableFile {
  return { blob: new Blob(['﻿', csvLegible(content)], { type: 'text/csv;charset=utf-8' }), filename };
}
