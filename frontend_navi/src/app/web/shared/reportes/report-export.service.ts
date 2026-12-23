import { Injectable } from '@angular/core';
import type { Column, Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { anchoUtil, colores, datos, documentoFormal, huellaDocumento, lista, renderPdf, seccion, tabla, texto as limpio } from '../../../shared/documentos/documento-pdf';
import { agregarHoja, crearLibro, guardarLibro, type Columna } from '../documentos/hoja-excel';
import { brand } from '../ui/brand';
import type { DownloadableFile } from '../ui/download-file';
import type { ReportData, ReportPeriod } from './report.models';

const costColor = '#9fb0c6';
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

/** Columnas de ingresos y costos por mes, dibujadas como vectores: nítidas al imprimir. */
function monthlyChart(meses: readonly Mes[]): Content {
  const [height, top, bottom, left] = [150, 8, 20, 56];
  const max = Math.max(1, ...meses.flatMap(mes => [mes.ingresos, mes.costos]));
  const step = 10 ** Math.floor(Math.log10(max));
  const limit = Math.ceil(max / step) * step;
  const y = (value: number) => top + (height - top - bottom) * (1 - Math.max(0, value) / limit);
  const slot = (anchoUtil - left) / meses.length;
  const bar = Math.min(26, slot * .3);
  const text = (x: number, at: number, anchor: string, value: string) =>
    `<text x="${x}" y="${at}" font-size="7.5" fill="${colores.tenue}" text-anchor="${anchor}">${value}</text>`;
  const lines = [0, .25, .5, .75, 1].map(part => {
    const at = y(limit * part);
    return `<line x1="${left}" x2="${anchoUtil}" y1="${at}" y2="${at}" stroke="${colores.borde}" stroke-width=".6"/>`
      + text(left - 6, at + 2.5, 'end', shortMoneyFormat.format(limit * part));
  });
  const rect = (x: number, value: number, color: string) =>
    `<rect x="${x}" y="${y(value)}" width="${bar}" height="${y(0) - y(value)}" fill="${color}"/>`;
  const bars = meses.map((mes, index) => {
    const center = left + slot * (index + .5);
    return rect(center - bar - 1, mes.ingresos, colores.primario) + rect(center + 1, mes.costos, costColor) + text(center, height - 5, 'middle', mes.label);
  });
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${anchoUtil}" height="${height}">${lines.join('')}${bars.join('')}</svg>`,
    margin: [0, 6, 0, 10],
  };
}

const legendItem = (label: string, color: string): Column => ({
  width: 'auto', columnGap: 5, margin: [0, 0, 14, 0],
  columns: [{ width: 8, canvas: [{ type: 'rect', x: 0, y: 1, w: 8, h: 8, r: 2, color }] }, { width: 'auto', text: label, fontSize: 7.5, color: colores.tenue }],
});

const usd = '"$"#,##0.00;[Red]-"$"#,##0.00';
const excelPercent = '0.0%';

/** Definición del reporte sobre la plantilla formal; separada de la generación para poder probarla. */
export async function reporteDocumento(
  report: ReportData, periodLabel: string, totalViajes: number, author = '', now = new Date(),
): Promise<TDocumentDefinitions> {
  const { meses, total, toneladas, viajes } = figures(report);
  const rutas = report.cargaPorRuta;
  const huella = await huellaDocumento({ report, periodLabel, totalViajes });
  const folio = `REP-${filenameDateFormat.format(now).replaceAll('-', '')}-${huella.slice(0, 4)}`;
  const row = (mes: Mes) => [mes.label, moneyFormat.format(mes.ingresos), moneyFormat.format(mes.costos), moneyFormat.format(mes.ganancia), percent(ratio(mes.ganancia, mes.ingresos) * 100)];
  const vacio = (mensaje: string): Content => ({ text: mensaje, color: colores.tenue });

  return documentoFormal({
    titulo: 'Reporte de resultados',
    subtitulo: `Operación naviera · ${periodLabel}`,
    folio,
    emitido: now,
    generado: now,
    claves: [
      { etiqueta: 'Ingresos', valor: moneyFormat.format(report.ingresosUSD) },
      { etiqueta: 'Costos operativos', valor: moneyFormat.format(report.costoOperativoUSD) },
      { etiqueta: 'Ganancia', valor: moneyFormat.format(report.margenOperativoUSD), tono: report.margenOperativoUSD < 0 ? 'peligro' : 'ok' },
      { etiqueta: 'Margen', valor: percent(report.margenPorcentaje) },
    ],
    secciones: [
      seccion(1, 'Alcance y operación', datos([
        { etiqueta: 'Periodo', valor: periodLabel },
        { etiqueta: 'Generado por', valor: limpio(author, 'NaviPort Tracking') },
        { etiqueta: 'Puntualidad', valor: totalViajes ? percent(report.puntualidad) : 'Sin viajes' },
        { etiqueta: 'Viajes del periodo', valor: numberFormat.format(totalViajes) },
        { etiqueta: 'Viajes completados', valor: numberFormat.format(report.viajesCompletados) },
        { etiqueta: 'Carga transportada', valor: `${numberFormat.format(toneladas)} t` },
      ], 3)),
      seccion(2, 'Evolución mensual', meses.length
        ? [
            { columns: [legendItem('Ingresos', colores.primario), legendItem('Costos', costColor)] },
            monthlyChart(meses),
            tabla(['Mes', 'Ingresos', 'Costos', 'Ganancia', 'Margen'], meses.map(row),
              { anchos: ['*', 'auto', 'auto', 'auto', 'auto'], derecha: [1, 2, 3, 4], pie: row(total) }),
          ]
        : vacio('No hay datos mensuales disponibles.')),
      // La fuente del PDF no incluye «→».
      seccion(3, 'Carga por ruta', rutas.length
        ? tabla(['Ruta', 'Toneladas', 'Parte del total', 'Viajes'],
            rutas.map(ruta => [ruta.ruta.replace('→', '–'), numberFormat.format(ruta.toneladas), percent(ratio(ruta.toneladas, toneladas) * 100), numberFormat.format(ruta.viajes)]),
            { anchos: ['*', 'auto', 'auto', 'auto'], derecha: [1, 2, 3], pie: ['Total', numberFormat.format(toneladas), toneladas ? '100 %' : '0 %', numberFormat.format(viajes)] })
        : vacio('No hay carga por ruta en este periodo.'), true),
      seccion(4, 'Observaciones', lista([
        'Los viajes se cuentan según su fecha de salida.',
        `Evolución mensual: ${evolutionNote.charAt(0).toLowerCase()}${evolutionNote.slice(1)}`,
        'La ganancia es la diferencia entre ingresos y costos operativos; el margen, su parte sobre los ingresos.',
      ])),
    ],
    huella,
    qr: `NAVIPORT|REPORTE|${folio}|${huella}`,
    firmas: [
      { rol: 'Emisor · sistema de reportes', nombre: 'NaviPort Tracking' },
      { rol: 'Generado por', nombre: limpio(author, 'Gerencia') },
    ],
    avisoPie: 'Uso interno: las cifras corresponden a los datos registrados en NaviPort al momento de generarlo.',
    logoSvg: brand.logo,
  });
}

@Injectable({ providedIn: 'root' })
export class ReportExportService {
  async createPdf(report: ReportData, periodLabel: string, totalViajes: number, author = ''): Promise<DownloadableFile> {
    const now = new Date();
    return { blob: await renderPdf(await reporteDocumento(report, periodLabel, totalViajes, author, now)), filename: filename(report.periodo, 'pdf', now) };
  }

  async createExcel(report: ReportData, periodLabel: string, totalViajes: number, author = ''): Promise<DownloadableFile> {
    const workbook = await crearLibro();
    const now = new Date();
    const { meses, total, toneladas, viajes } = figures(report);
    const generated = author ? `${generatedFormat.format(now)} por ${author}` : generatedFormat.format(now);
    const context = (detail: string) => [['Periodo', periodLabel], ['Generado', generated], ['Contiene', detail]] as const;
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
