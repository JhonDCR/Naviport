import type { Borders, Cell, Workbook } from 'exceljs';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';

export interface Columna {
  title: string;
  width: number;
  align?: 'left' | 'center' | 'right';
  /** Formato numérico o de fecha de Excel. */
  format?: string;
}

interface Hoja {
  name: string;
  title: string;
  /** Datos del documento bajo el título: «Periodo», «Generado»… */
  context: readonly (readonly [string, string])[];
  columns: readonly Columna[];
  rows: readonly (readonly (string | number | Date)[])[];
  totals?: readonly (string | number)[];
  filter?: boolean;
  /** Ajuste de una celda de datos, con fila y columna desde 0. */
  decorate?: (cell: Cell, row: number, column: number) => void;
}

export const excelColor = (hex: string): string => `FF${hex.slice(1).toUpperCase()}`;
const white = 'FFFFFFFF';
const ink = excelColor(brand.colors.ink);
const muted = excelColor(brand.colors.muted);
const line = { style: 'thin', color: { argb: excelColor(brand.colors.border) } } as const;
const grid: Partial<Borders> = { top: line, right: line, bottom: line, left: line };

function fill(cell: Cell, color: string): void {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
}

/** Hoja con la presentación común: título, contexto y una tabla con cuadrícula, lista para imprimir. */
export function agregarHoja(workbook: Workbook, { name, title, context, columns, rows, totals, filter, decorate }: Hoja): void {
  const headerRow = context.length + 3;
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: headerRow, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${headerRow}:${headerRow}` },
  });
  sheet.columns = columns.map(({ width }) => ({ width }));
  const place = (cell: Cell, { align = 'left' }: Columna) => {
    cell.alignment = { vertical: 'middle', horizontal: align, indent: align === 'center' ? 0 : 1 };
    cell.border = grid;
  };

  sheet.mergeCells(1, 1, 1, columns.length);
  const heading = sheet.getCell(1, 1);
  heading.value = `${brand.name} · ${title}`;
  heading.font = { bold: true, size: 16, color: { argb: white } };
  heading.alignment = { vertical: 'middle', indent: 1 };
  fill(heading, excelColor(brand.colors.navy));
  sheet.getRow(1).height = 36;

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
    const cell = header.getCell(index + 1);
    cell.value = column.title;
    cell.font = { bold: true, color: { argb: white } };
    place(cell, column);
    fill(cell, excelColor(brand.colors.primary));
  });

  rows.forEach((values, rowIndex) => {
    const row = sheet.addRow([...values]);
    row.height = 21;
    row.eachCell({ includeEmpty: true }, (cell, number) => {
      const column = columns[number - 1];
      place(cell, column);
      cell.font = { color: { argb: ink }, bold: number === 1 };
      if (column.format) cell.numFmt = column.format;
      if (rowIndex % 2) fill(cell, excelColor(brand.colors.surface));
      decorate?.(cell, rowIndex, number - 1);
    });
  });

  if (totals && rows.length) {
    const row = sheet.addRow([...totals]);
    row.height = 24;
    row.eachCell({ includeEmpty: true }, (cell, number) => {
      const column = columns[number - 1];
      place(cell, column);
      cell.border = { ...grid, top: { style: 'medium', color: { argb: excelColor(brand.colors.navy) } } };
      cell.font = { bold: true, color: { argb: ink } };
      if (column.format) cell.numFmt = column.format;
    });
  }
  if (filter) sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + rows.length, column: columns.length } };
}

/** Libro nuevo con autor; ExcelJS se descarga la primera vez que se usa. */
export async function crearLibro(): Promise<Workbook> {
  // ExcelJS es CommonJS: según el empaquetado, sus clases llegan sueltas o dentro de `default`.
  const modulo = await import('exceljs') as typeof import('exceljs') & { default?: typeof import('exceljs') };
  const workbook = new (modulo.Workbook ?? modulo.default!.Workbook)();
  workbook.creator = brand.name;
  return workbook;
}

export async function guardarLibro(workbook: Workbook, filename: string): Promise<DownloadableFile> {
  const buffer = await workbook.xlsx.writeBuffer();
  return { blob: new Blob([new Uint8Array(buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename };
}
