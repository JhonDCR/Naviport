import { agregarHoja, crearLibro, excelColor, guardarLibro, type Columna } from '../shared/documentos/hoja-excel';
import { brand } from '../shared/ui/brand';
import type { DownloadableFile } from '../shared/ui/download-file';
import { capital, dayLabel, type Tono } from './envio';

export interface FilaEnvio {
  codigoContenedor: string;
  tipo: string;
  origin: string | null;
  destination: string | null;
  vessel: string | null;
  departure: number | null;
  arrival: number | null;
  state: string;
  tone: Tono;
}

interface Contexto { client: string; filter: string }

const toneColors: Record<Tono, string> = { info: 'FF004BC8', success: 'FF1C7A45', danger: 'FFB4232F', pending: 'FF8A5A00', neutral: excelColor(brand.colors.muted) };
const dayMs = 86_400_000;
/** Ecuador continental: UTC−5. Excel no guarda zona horaria, así que se escribe el día local. */
const ecuadorOffsetMs = 5 * 3_600_000;

const columns: readonly Columna[] = [
  { title: 'Contenedor', width: 22 }, { title: 'Tipo', width: 15 }, { title: 'Origen', width: 20 }, { title: 'Destino', width: 20 },
  { title: 'Buque', width: 24 }, { title: 'Salida', width: 14, align: 'center', format: 'dd/mm/yyyy' },
  { title: 'Llegada prevista', width: 18, align: 'center', format: 'dd/mm/yyyy' }, { title: 'Estado', width: 18 },
];
const stateColumn = columns.length - 1;

function excelDay(time: number | null): Date | string {
  return time === null ? 'Por confirmar' : new Date(Math.floor((time - ecuadorOffsetMs) / dayMs) * dayMs);
}

/** Lista de envíos en Excel: título, contexto y una tabla con filtros, fechas reales y cuadrícula. */
export async function enviosExcel(rows: readonly FilaEnvio[], { client, filter }: Contexto, now = Date.now()): Promise<DownloadableFile> {
  const workbook = await crearLibro();
  agregarHoja(workbook, {
    name: 'Envíos',
    title: 'Lista de envíos',
    context: [
      ['Cliente', client || 'Sin nombre'],
      ['Generado', dayLabel(now)],
      ['Incluye', `${filter} (${rows.length} ${rows.length === 1 ? 'envío' : 'envíos'})`],
    ],
    columns,
    rows: rows.map(item => [item.codigoContenedor, capital(item.tipo), item.origin ?? 'Por confirmar', item.destination ?? 'Por confirmar',
      item.vessel ?? 'Por confirmar', excelDay(item.departure), excelDay(item.arrival), item.state]),
    filter: true,
    decorate: (cell, row, column) => {
      if (column === stateColumn) cell.font = { bold: true, color: { argb: toneColors[rows[row].tone] } };
    },
  });
  return guardarLibro(workbook, `naviport-envios-${new Date(now - ecuadorOffsetMs).toISOString().slice(0, 10)}.xlsx`);
}
