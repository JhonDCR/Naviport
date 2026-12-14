import type { Column, Content, ContentTable, CustomTableLayout, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';
import type { ManifiestoBL } from './manifiesto';
import { renderPdf } from './pdf';

const { colors } = brand;
const success = '#1c7a45';
const pageMargin = 42;
/** Ancho útil de una hoja A4 (595 pt) sin márgenes. */
const pageWidth = 595 - pageMargin * 2;
const timeZone = 'America/Guayaquil';
const dateFormat = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
const dateTimeFormat = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone });
const moneyFormat = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
const numberFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

function text(value: unknown): string {
  const clean = typeof value === 'string' ? value.trim() : '';
  return clean && clean !== 'N/A' ? clean : 'Por confirmar';
}

function sentence(value: unknown): string {
  const clean = text(value).replaceAll('_', ' ');
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function date(value: string, format = dateFormat): string {
  const time = Date.parse(value);
  return Number.isFinite(time) ? format.format(time) : 'Por confirmar';
}

/** «Guayaquil (Puerto Marítimo - ECU)» → ciudad destacada y puerto en segundo plano. */
function port(value: string | undefined, alignment: 'left' | 'right', label: string): Column {
  const [city, detail] = text(value).split(' (');
  return {
    stack: [
      { text: label, style: 'label' },
      { text: city, style: 'city' },
      { text: detail ? detail.replace(/\)$/, '') : ' ', style: 'hint' },
    ],
    alignment,
    width: '*',
  };
}

const cardLayout: CustomTableLayout = {
  hLineWidth: () => .75, vLineWidth: () => .75, hLineColor: () => colors.border, vLineColor: () => colors.border,
  paddingLeft: () => 14, paddingRight: () => 14, paddingTop: () => 12, paddingBottom: () => 12,
};

const rowsLayout: CustomTableLayout = {
  hLineWidth: (index, { table }) => index === 0 || index === table.body.length ? 0 : .5, vLineWidth: () => 0, hLineColor: () => colors.border,
  paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 5.5, paddingBottom: () => 5.5,
};

const eventsLayout: CustomTableLayout = {
  hLineWidth: (index, { table }) => index === 0 || index === table.body.length ? 0 : .5, vLineWidth: () => 0, hLineColor: () => colors.border,
  paddingLeft: () => 8, paddingRight: () => 8, paddingTop: () => 6, paddingBottom: () => 6,
};

function card(content: Content): ContentTable {
  return { table: { widths: ['*'], body: [[{ stack: [content] }]] }, layout: cardLayout };
}

/** Bloque con título y filas «dato · valor». */
function section(title: string, rows: [string, string][]): TableCell {
  const body: TableCell[][] = rows.map(([label, value]) => [{ text: label, style: 'term' }, { text: value, style: 'value' }]);
  return { stack: [{ text: title, style: 'section' }, { table: { widths: [78, '*'], body }, layout: rowsLayout }] };
}

function summary(cells: [string, string][]): Content {
  return {
    table: {
      widths: cells.map(() => '*'),
      body: [cells.map(([label, value]) => ({ stack: [{ text: label, style: 'label' }, { text: value, style: 'figure' }], fillColor: colors.surface }))],
    },
    layout: {
      hLineWidth: () => 0, vLineWidth: index => index > 0 && index < cells.length ? 2 : 0, vLineColor: () => '#ffffff',
      paddingLeft: () => 12, paddingRight: () => 12, paddingTop: () => 10, paddingBottom: () => 10,
    },
  };
}

function route(voyage: NonNullable<ManifiestoBL['embarque']>): Content {
  const lineWidth = 150;
  return card({
    stack: [
      {
        columns: [
          port(voyage.origen, 'left', 'Puerto de origen'),
          {
            width: lineWidth, margin: [0, 18, 0, 0],
            canvas: [
              { type: 'line', x1: 5, y1: 4, x2: lineWidth - 5, y2: 4, lineWidth: 1.5, lineColor: colors.primary, dash: { length: 4, space: 3 } },
              { type: 'ellipse', x: 4, y: 4, r1: 4, r2: 4, color: colors.primary },
              { type: 'ellipse', x: lineWidth - 5, y: 4, r1: 4, r2: 4, lineColor: colors.primary, lineWidth: 1.5, color: '#ffffff' },
            ],
          },
          port(voyage.destino, 'right', 'Puerto de destino'),
        ],
        columnGap: 14,
      },
      {
        columns: [
          { text: [{ text: 'Buque  ', style: 'term' }, { text: text(voyage.buque), bold: true }] },
          { text: [{ text: 'Viaje  ', style: 'term' }, { text: text(voyage.codigo), bold: true }], alignment: 'right' },
        ],
        margin: [0, 12, 0, 0],
      },
    ],
  });
}

function history(events: NonNullable<ManifiestoBL['eventos']>): Content {
  const rows: TableCell[][] = [...events].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha)).map(event => {
    const done = event.completado !== false;
    return [
      { text: date(event.fecha), color: colors.muted },
      { text: sentence(event.estado), bold: true },
      { text: text(event.ubicacion) },
      { text: done ? 'Completado' : 'Previsto', color: done ? success : colors.muted, bold: done, alignment: 'right' },
    ];
  });
  return {
    stack: [
      { text: 'Historial del contenedor', style: 'section', margin: [0, 0, 0, 8] },
      {
        table: {
          headerRows: 1, dontBreakRows: true, widths: [72, '*', '*', 66],
          body: [['Fecha', 'Movimiento', 'Lugar', { text: 'Situación', alignment: 'right' as const }]
            .map(cell => typeof cell === 'string' ? { text: cell, style: 'tableHeader' } : { ...cell, style: 'tableHeader' }), ...rows],
        },
        layout: eventsLayout,
      },
    ],
    margin: [0, 18, 0, 0],
  };
}

/** Plantilla A4 del manifiesto: identidad, resumen, recorrido, partes y movimientos. */
export function manifiestoDocumento(bl: ManifiestoBL, now = new Date()): TDocumentDefinitions {
  const gap: TableCell = { text: '', border: [false, false, false, false] };
  // Una sola tabla, para que ambos bloques tengan el mismo alto.
  const parties: Content = {
    table: { widths: ['*', 0, '*'], body: [[
      section('Consignatario', [
        ['Nombre', text(bl.consignatario.nombre)], ['Empresa', text(bl.consignatario.empresa)],
        ['RUC', text(bl.consignatario.ruc)], ['Dirección', text(bl.consignatario.direccionLegal)],
      ]),
      gap,
      section('Contenedor', [
        ['Código', text(bl.contenedor.codigo)], ['Tipo', sentence(bl.contenedor.tipo)],
        ['Peso', `${numberFormat.format(bl.contenedor.pesoToneladas)} t`], ['Precinto', text(bl.contenedor.numeroPrecinto)],
        ['Flete', moneyFormat.format(bl.contenedor.valorFleteUSD)],
      ]),
    ]] },
    layout: { ...cardLayout, paddingLeft: column => column === 1 ? 0 : 14 },
    margin: [0, 14, 0, 0],
  };
  return {
    info: { title: `Manifiesto ${bl.numeroDocumento}`, author: brand.name, subject: 'Manifiesto aduanero (Bill of Lading)' },
    pageSize: 'A4',
    pageMargins: [pageMargin, 96, pageMargin, 54],
    header: {
      margin: [pageMargin, 32, pageMargin, 0],
      stack: [
        {
          columns: [
            { svg: brand.logo, width: 30, height: 30 },
            { stack: [{ text: brand.name, style: 'brand' }, { text: brand.tagline, style: 'hint' }], margin: [8, 1, 0, 0] },
            { stack: [{ text: 'Bill of Lading', style: 'hint' }, { text: bl.numeroDocumento, bold: true, fontSize: 11, color: colors.navy }], alignment: 'right', margin: [0, 3, 0, 0] },
          ],
        },
        { canvas: [{ type: 'line', x1: 0, y1: 0, x2: pageWidth, y2: 0, lineWidth: 1.5, lineColor: colors.primary }], margin: [0, 12, 0, 0] },
      ],
    },
    footer: (page, pages) => ({
      margin: [pageMargin, 14, pageMargin, 0],
      columns: [
        { text: `${brand.name} · Generado el ${dateTimeFormat.format(now)}`, style: 'hint' },
        { text: `Página ${page} de ${pages}`, style: 'hint', alignment: 'right' },
      ],
    }),
    content: [
      { text: 'Manifiesto aduanero', style: 'title' },
      summary([
        ['Emisión', date(bl.fechaEmision)], ['Estado en aduana', sentence(bl.estadoAduana)], ['Partida arancelaria', text(bl.partidaArancelaria)],
      ]),
      ...(bl.embarque ? [{ ...(route(bl.embarque) as ContentTable), margin: [0, 14, 0, 0] as [number, number, number, number] }] : []),
      parties,
      ...(bl.eventos?.length ? [history(bl.eventos)] : []),
    ],
    defaultStyle: { font: 'Roboto', fontSize: 9, color: colors.ink, lineHeight: 1.15 },
    styles: {
      brand: { bold: true, fontSize: 15, color: colors.navy },
      title: { bold: true, fontSize: 21, color: colors.navy, margin: [0, 0, 0, 12] },
      section: { bold: true, fontSize: 11, color: colors.navy, margin: [0, 0, 0, 4] },
      label: { fontSize: 8, color: colors.muted, margin: [0, 0, 0, 2] },
      figure: { bold: true, fontSize: 11, color: colors.navy },
      city: { bold: true, fontSize: 16, color: colors.navy },
      hint: { fontSize: 8, color: colors.muted },
      term: { color: colors.muted },
      value: { bold: true, alignment: 'right' },
      tableHeader: { bold: true, color: '#ffffff', fillColor: colors.navy },
    },
  };
}

export async function manifiestoPdf(bl: ManifiestoBL): Promise<DownloadableFile> {
  return { blob: await renderPdf(manifiestoDocumento(bl)), filename: `${bl.numeroDocumento}.pdf` };
}
