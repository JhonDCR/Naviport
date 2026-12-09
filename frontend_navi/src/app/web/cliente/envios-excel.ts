import type { Borders, Cell } from 'exceljs';
import { brand } from '../shared/ui/brand';
import type { DownloadableFile } from '../shared/ui/download-file';
import { dayLabel, type Tono } from './envio';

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

const argb = (hex: string): string => `FF${hex.slice(1).toUpperCase()}`;
const ink = argb(brand.colors.ink);
const muted = argb(brand.colors.muted);
const line = { style: 'thin', color: { argb: argb(brand.colors.border) } } as const;
const grid: Partial<Borders> = { top: line, right: line, bottom: line, left: line };
const toneColors: Record<Tono, string> = { info: 'FF004BC8', success: 'FF1C7A45', danger: 'FFB4232F', pending: 'FF8A5A00', neutral: muted };
const dayMs = 86_400_000;
/** Ecuador continental: UTC−5. Excel no guarda zona horaria, así que se escribe el día local. */
const ecuadorOffsetMs = 5 * 3_600_000;

const columns = [
  { title: 'Contenedor', width: 22 }, { title: 'Tipo', width: 15 }, { title: 'Origen', width: 20 }, { title: 'Destino', width: 20 },
  { title: 'Buque', width: 24 }, { title: 'Salida', width: 14 }, { title: 'Llegada prevista', width: 18 }, { title: 'Estado', width: 18 },
];
const headerRow = 6;
const stateColumn = 8;
const dateColumns = [6, 7];

function excelDay(time: number | null): Date | string {
  return time === null ? 'Por confirmar' : new Date(Math.floor((time - ecuadorOffsetMs) / dayMs) * dayMs);
}

function fill(cell: Cell, color: string): void {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
}

/** Lista de envíos en Excel: título, contexto y una tabla con filtros, fechas reales y cuadrícula. */
export async function enviosExcel(rows: readonly FilaEnvio[], { client, filter }: Contexto, now = Date.now()): Promise<DownloadableFile> {
  const { Workbook } = await import('exceljs');
  const workbook = new Workbook();
  workbook.creator = brand.name;
  const sheet = workbook.addWorksheet('Envíos', {
    views: [{ state: 'frozen', ySplit: headerRow, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${headerRow}:${headerRow}` },
  });
  sheet.columns = columns.map(({ width }) => ({ width }));

  sheet.mergeCells(1, 1, 1, columns.length);
  const title = sheet.getCell(1, 1);
  title.value = `${brand.name} · Lista de envíos`;
  title.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
  title.alignment = { vertical: 'middle', indent: 1 };
  fill(title, argb(brand.colors.navy));
  sheet.getRow(1).height = 36;

  const context = [
    ['Cliente', client || 'Sin nombre'],
    ['Generado', dayLabel(now)],
    ['Incluye', `${filter} (${rows.length} ${rows.length === 1 ? 'envío' : 'envíos'})`],
  ];
  context.forEach(([label, value], index) => {
    const row = sheet.getRow(index + 2);
    row.height = 18;
    sheet.mergeCells(index + 2, 2, index + 2, columns.length);
    row.getCell(1).value = label;
    row.getCell(1).font = { color: { argb: muted } };
    row.getCell(1).alignment = { vertical: 'middle', indent: 1 };
    row.getCell(2).value = value;
    row.getCell(2).font = { bold: true, color: { argb: ink } };
    row.getCell(2).alignment = { vertical: 'middle' };
  });

  const header = sheet.getRow(headerRow);
  header.height = 26;
  columns.forEach((column, index) => {
    const isDate = dateColumns.includes(index + 1);
    const cell = header.getCell(index + 1);
    cell.value = column.title;
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: isDate ? 'center' : 'left', indent: isDate ? 0 : 1 };
    cell.border = grid;
    fill(cell, argb(brand.colors.primary));
  });

  rows.forEach((item, index) => {
    const row = sheet.addRow([item.codigoContenedor, item.tipo, item.origin ?? 'Por confirmar', item.destination ?? 'Por confirmar',
      item.vessel ?? 'Por confirmar', excelDay(item.departure), excelDay(item.arrival), item.state]);
    row.height = 21;
    row.eachCell((cell, column) => {
      const isDate = dateColumns.includes(column);
      cell.border = grid;
      cell.font = { color: { argb: column === stateColumn ? toneColors[item.tone] : ink }, bold: column === 1 || column === stateColumn };
      cell.alignment = { vertical: 'middle', horizontal: isDate ? 'center' : 'left', indent: isDate ? 0 : 1 };
      if (isDate) cell.numFmt = 'dd/mm/yyyy';
      if (index % 2) fill(cell, argb(brand.colors.surface));
    });
  });
  sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + rows.length, column: columns.length } };

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    blob: new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    filename: `naviport-envios-${new Date(now - ecuadorOffsetMs).toISOString().slice(0, 10)}.xlsx`,
  };
}
