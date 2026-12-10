import { Injectable } from '@angular/core';
import type { Column, Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { agregarHoja, crearLibro, guardarLibro, type Columna } from '../documentos/hoja-excel';
import { renderPdf } from '../documentos/pdf';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';
import type { ReportData, ReportPeriod } from './report.models';

export const pdfSections = [
  { id: 'resumen', label: 'Resumen de resultados' },
  { id: 'evolucion', label: 'Evolución mensual' },
  { id: 'rutas', label: 'Carga por ruta' },
] as const;
export type PdfSection = typeof pdfSections[number]['id'];

const { colors } = brand;
const costColor = '#9fb0c6';
const positive = '#1c7a45';
const negative = '#b4232f';
const pageMargin = 40;
/** Ancho útil de una hoja A4 (595 pt) sin márgenes. */
const pageWidth = 595 - pageMargin * 2;
const timeZone = 'America/Guayaquil';
const moneyFormat = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const shortMoneyFormat = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const numberFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
const generatedFormat = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone });
const filenameDateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

const evolutionNote = 'Últimos meses de operación; no depende del periodo elegido.';
const percent = (value: number): string => `${percentFormat.format(value)} %`;
const ratio = (part: number, total: number): number => total > 0 ? part / total : 0;
const sum = <T>(rows: readonly T[], value: (row: T) => number): number => rows.reduce((total, row) => total + value(row), 0);
const filename = (period: ReportPeriod, extension: string, date: Date): string => `naviport-reporte-${period}-${filenameDateFormat.format(date)}.${extension}`;

interface Mes { label: string; ingresos: number; costos: number; ganancia: number }

/** Cifras derivadas que comparten el PDF y el Excel. */
function figures(report: ReportData) {
  const meses: Mes[] = report.evolucionIngresos.map(({ mes, anio, ingresosUSD, costoOperativoUSD }) => ({
    label: `${mes} ${anio}`, ingresos: ingresosUSD, costos: costoOperativoUSD, ganancia: ingresosUSD - costoOperativoUSD,
  }));
  const ingresos = sum(meses, mes => mes.ingresos);
  const costos = sum(meses, mes => mes.costos);
  const total: Mes = { label: 'Total', ingresos, costos, ganancia: ingresos - costos };
  return {
    meses,
    total,
    toneladas: sum(report.cargaPorRuta, ruta => ruta.toneladas),
    viajes: sum(report.cargaPorRuta, ruta => ruta.viajes),
  };
}

function cards(items: readonly { label: string; value: string; hint: string; color?: string }[]): Content {
  return {
    table: {
      widths: items.map(() => '*'),
      body: [items.map(({ label, value, hint, color }): TableCell => ({
        stack: [{ text: label, style: 'label' }, { text: value, style: 'figure', color: color ?? colors.navy }, { text: hint, style: 'hint' }],
        fillColor: colors.surface,
      }))],
    },
    layout: {
      hLineWidth: () => 0, vLineWidth: index => index > 0 && index < items.length ? 4 : 0, vLineColor: () => '#ffffff',
      paddingLeft: () => 12, paddingRight: () => 8, paddingTop: () => 11, paddingBottom: () => 11,
    },
    margin: [0, 0, 0, 5],
  };
}

function table(headers: string[], rows: string[][], totals: string[]): Content {
  const cells = (row: string[], extra: object = {}): TableCell[] =>
    row.map((text, index): TableCell => ({ text, alignment: index ? 'right' : 'left', ...extra }));
  const isTotal = (index: number, count: number) => index === count - 1;
  return {
    table: {
      headerRows: 1, keepWithHeaderRows: 1, dontBreakRows: true, widths: ['*', ...headers.slice(1).map(() => 'auto')],
      body: [
        cells(headers, { bold: true, color: '#ffffff', fillColor: colors.navy }),
        ...rows.map((row, index) => cells(row, index % 2 ? { fillColor: colors.surface } : {})),
        cells(totals, { bold: true, color: colors.navy }),
      ],
    },
    layout: {
      hLineWidth: (index, node) => isTotal(index, node.table.body.length) ? 1 : .5, vLineWidth: () => 0,
      hLineColor: (index, node) => isTotal(index, node.table.body.length) ? colors.navy : colors.border,
      paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 6, paddingBottom: () => 6,
    },
  };
}

/** Columnas de ingresos y costos por mes, dibujadas como vectores: nítidas al imprimir. */
function monthlyChart(meses: readonly Mes[]): Content {
  const [height, top, bottom, left] = [150, 8, 20, 56];
  const max = Math.max(1, ...meses.flatMap(mes => [mes.ingresos, mes.costos]));
  const step = 10 ** Math.floor(Math.log10(max));
  const limit = Math.ceil(max / step) * step;
  const y = (value: number) => top + (height - top - bottom) * (1 - Math.max(0, value) / limit);
  const slot = (pageWidth - left) / meses.length;
  const bar = Math.min(26, slot * .3);
  const text = (x: number, at: number, anchor: string, value: string) =>
    `<text x="${x}" y="${at}" font-size="7.5" fill="${colors.muted}" text-anchor="${anchor}">${value}</text>`;
  const lines = [0, .25, .5, .75, 1].map(part => {
    const at = y(limit * part);
    return `<line x1="${left}" x2="${pageWidth}" y1="${at}" y2="${at}" stroke="${colors.border}" stroke-width=".6"/>`
      + text(left - 6, at + 2.5, 'end', shortMoneyFormat.format(limit * part));
  });
  const rect = (x: number, value: number, color: string) =>
    `<rect x="${x}" y="${y(value)}" width="${bar}" height="${y(0) - y(value)}" fill="${color}"/>`;
  const bars = meses.map((mes, index) => {
    const center = left + slot * (index + .5);
    return rect(center - bar - 1, mes.ingresos, colors.primary) + rect(center + 1, mes.costos, costColor) + text(center, height - 5, 'middle', mes.label);
  });
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${height}">${lines.join('')}${bars.join('')}</svg>`,
    margin: [0, 6, 0, 10],
  };
}

const legendItem = (label: string, color: string): Column => ({
  width: 'auto', columnGap: 5, margin: [0, 0, 14, 0],
  columns: [{ width: 8, canvas: [{ type: 'rect', x: 0, y: 1, w: 8, h: 8, r: 2, color }] }, { width: 'auto', text: label, style: 'hint' }],
});

function heading(title: string, hint: string): Content[] {
  return [{ text: title, style: 'section', headlineLevel: 1 }, { text: hint, style: 'sectionHint' }];
}

const usd = '"$"#,##0.00;[Red]-"$"#,##0.00';
const excelPercent = '0.0%';

@Injectable({ providedIn: 'root' })
export class ReportExportService {
  async createPdf(
    report: ReportData, periodLabel: string, totalViajes: number,
    sections: readonly PdfSection[] = pdfSections.map(item => item.id),
  ): Promise<DownloadableFile> {
    if (!sections.length) throw new Error('Selecciona al menos una sección del PDF.');
    const now = new Date();
    const { meses, total, toneladas, viajes } = figures(report);
    const rutas = report.cargaPorRuta;
    const content: Content[] = [
      { text: 'Reporte de resultados', style: 'title' },
      { text: `${periodLabel} · viajes según su fecha de salida`, style: 'subtitle' },
    ];
    if (sections.includes('resumen')) {
      content.push(
        cards([
          { label: 'Ingresos', value: shortMoneyFormat.format(report.ingresosUSD), hint: 'Por los viajes del periodo' },
          { label: 'Costos operativos', value: shortMoneyFormat.format(report.costoOperativoUSD), hint: `${percent(ratio(report.costoOperativoUSD, report.ingresosUSD) * 100)} de los ingresos` },
          { label: 'Ganancia', value: shortMoneyFormat.format(report.margenOperativoUSD), hint: `${percent(report.margenPorcentaje)} de los ingresos`, color: report.margenOperativoUSD < 0 ? negative : positive },
        ]),
        cards([
          { label: 'Viajes del periodo', value: numberFormat.format(totalViajes), hint: `${numberFormat.format(report.viajesCompletados)} completados` },
          { label: 'Carga transportada', value: `${numberFormat.format(toneladas)} t`, hint: `En ${rutas.length} ${rutas.length === 1 ? 'ruta' : 'rutas'}` },
          { label: 'Puntualidad', value: totalViajes ? percent(report.puntualidad) : 'Sin datos', hint: totalViajes ? 'Viajes sin retraso' : 'Sin viajes en el periodo' },
        ]),
      );
    }
    if (sections.includes('evolucion')) {
      const row = (mes: Mes) => [mes.label, moneyFormat.format(mes.ingresos), moneyFormat.format(mes.costos), moneyFormat.format(mes.ganancia), percent(ratio(mes.ganancia, mes.ingresos) * 100)];
      content.push({
        unbreakable: true,
        stack: meses.length
          ? [...heading('Evolución mensual', evolutionNote), { columns: [legendItem('Ingresos', colors.primary), legendItem('Costos', costColor)] }, monthlyChart(meses)]
          : heading('Evolución mensual', 'No hay datos mensuales disponibles.'),
      });
      if (meses.length) content.push(table(['Mes', 'Ingresos', 'Costos', 'Ganancia', 'Margen'], meses.map(row), row(total)));
    }
    if (sections.includes('rutas')) {
      content.push(...heading('Carga por ruta', rutas.length ? `Toneladas y viajes · ${periodLabel}` : 'No hay carga por ruta en este periodo.'));
      if (rutas.length) {
        content.push(table(['Ruta', 'Toneladas', 'Parte del total', 'Viajes'],
          // La fuente del PDF no incluye «→».
          rutas.map(ruta => [ruta.ruta.replace('→', '–'), numberFormat.format(ruta.toneladas), percent(ratio(ruta.toneladas, toneladas) * 100), numberFormat.format(ruta.viajes)]),
          ['Total', numberFormat.format(toneladas), toneladas ? '100 %' : '0 %', numberFormat.format(viajes)]));
      }
    }

    const document: TDocumentDefinitions = {
      info: { title: `${brand.name} · Reporte de resultados · ${periodLabel}`, author: brand.name, subject: 'Resultados de la operación naviera' },
      pageSize: 'A4',
      pageMargins: [pageMargin, 74, pageMargin, 56],
      // Un título de sección no se queda solo al final de la hoja.
      pageBreakBefore: node => node.headlineLevel === 1 && (node.startPosition?.verticalRatio ?? 0) > .82,
      header: {
        margin: [pageMargin, 24, pageMargin, 0],
        stack: [
          {
            columns: [
              { svg: brand.logo, width: 22, height: 22 },
              { stack: [{ text: brand.name, style: 'brand' }, { text: brand.tagline, style: 'hint' }], margin: [8, 0, 0, 0] },
              { text: periodLabel, style: 'pageMeta', alignment: 'right', margin: [0, 6, 0, 0] },
            ],
          },
          { canvas: [{ type: 'line', x1: 0, x2: pageWidth, y1: 0, y2: 0, lineColor: colors.border }], margin: [0, 9, 0, 0] },
        ],
      },
      footer: (currentPage, pageCount) => ({
        margin: [pageMargin, 0, pageMargin, 24],
        columns: [
          { text: `Generado el ${generatedFormat.format(now)}`, style: 'hint' },
          { text: `Página ${currentPage} de ${pageCount}`, style: 'hint', alignment: 'right' },
        ],
      }),
      content,
      defaultStyle: { font: 'Roboto', fontSize: 9, color: colors.ink },
      styles: {
        brand: { bold: true, color: colors.navy, fontSize: 11 },
        pageMeta: { color: colors.muted, fontSize: 8, bold: true },
        title: { bold: true, color: colors.navy, fontSize: 22, margin: [0, 0, 0, 3] },
        subtitle: { color: colors.muted, fontSize: 9.5, margin: [0, 0, 0, 16] },
        section: { bold: true, color: colors.navy, fontSize: 13, margin: [0, 18, 0, 2] },
        sectionHint: { color: colors.muted, fontSize: 8.5, margin: [0, 0, 0, 10] },
        label: { color: colors.muted, fontSize: 8 },
        figure: { bold: true, fontSize: 16, margin: [0, 3, 0, 2] },
        hint: { color: colors.muted, fontSize: 7.5 },
      },
    };
    return { blob: await renderPdf(document), filename: filename(report.periodo, 'pdf', now) };
  }

  async createExcel(report: ReportData, periodLabel: string, totalViajes: number): Promise<DownloadableFile> {
    const workbook = await crearLibro();
    const now = new Date();
    const { meses, total, toneladas, viajes } = figures(report);
    const context = (detail: string) => [['Periodo', periodLabel], ['Generado', generatedFormat.format(now)], ['Contiene', detail]] as const;
    const money = (title: string): Columna => ({ title, width: 20, align: 'right', format: usd });

    const summary: readonly (readonly [string, number | string, string, string?])[] = [
      ['Ingresos', report.ingresosUSD, 'Por los viajes del periodo', usd],
      ['Costos operativos', report.costoOperativoUSD, 'Gasto de la operación', usd],
      ['Ganancia', report.margenOperativoUSD, 'Ingresos menos costos', usd],
      ['Margen', report.margenPorcentaje / 100, 'Ganancia sobre los ingresos', excelPercent],
      ['Viajes del periodo', totalViajes, 'Según su fecha de salida', '#,##0'],
      ['Viajes completados', report.viajesCompletados, 'Llegaron a su destino', '#,##0'],
      ['Carga transportada', toneladas, 'Toneladas', '#,##0.00'],
      totalViajes ? ['Puntualidad', report.puntualidad / 100, 'Viajes sin retraso', excelPercent] : ['Puntualidad', 'Sin datos', 'Sin viajes en el periodo'],
    ];
    agregarHoja(workbook, {
      name: 'Resumen', title: 'Reporte de resultados', context: context('Ingresos, costos, ganancia y operación'),
      columns: [{ title: 'Indicador', width: 28 }, { title: 'Valor', width: 22, align: 'right' }, { title: 'Detalle', width: 36 }],
      rows: summary.map(([label, value, detail]) => [label, value, detail]),
      decorate: (cell, row, column) => {
        if (column !== 1) return;
        const format = summary[row][3];
        cell.font = { ...cell.font, bold: true };
        if (format) cell.numFmt = format;
      },
    });

    const month = (mes: Mes) => [mes.label, mes.ingresos, mes.costos, mes.ganancia, ratio(mes.ganancia, mes.ingresos)];
    agregarHoja(workbook, {
      name: 'Evolución mensual', title: 'Evolución mensual', context: context(evolutionNote),
      columns: [{ title: 'Mes', width: 22 }, money('Ingresos'), money('Costos'), money('Ganancia'), { title: 'Margen', width: 14, align: 'right', format: excelPercent }],
      rows: meses.map(month), totals: month(total), filter: true,
    });

    agregarHoja(workbook, {
      name: 'Carga por ruta', title: 'Carga por ruta', context: context('Toneladas y viajes de cada ruta'),
      columns: [
        { title: 'Ruta', width: 42 }, { title: 'Toneladas', width: 18, align: 'right', format: '#,##0.00' },
        { title: 'Parte del total', width: 18, align: 'right', format: excelPercent }, { title: 'Viajes', width: 14, align: 'right', format: '#,##0' },
      ],
      rows: report.cargaPorRuta.map(ruta => [ruta.ruta, ruta.toneladas, ratio(ruta.toneladas, toneladas), ruta.viajes]),
      totals: ['Total', toneladas, toneladas ? 1 : 0, viajes], filter: true,
    });
    return guardarLibro(workbook, filename(report.periodo, 'xlsx', now));
  }
}
