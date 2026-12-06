import { Injectable } from '@angular/core';
import { boatOutline } from 'ionicons/icons';
import type { Workbook, Worksheet } from 'exceljs';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { DownloadableFile } from '../ui/download-file';
import type { ReportData, ReportPeriod } from './report.models';

export const pdfSections = [
  { id: 'resumen', label: 'Resumen ejecutivo' },
  { id: 'evolucion', label: 'Evolución mensual' },
  { id: 'rutas', label: 'Carga por ruta' },
] as const;
export type PdfSection = typeof pdfSections[number]['id'];
const reportLogo = boatOutline.slice(boatOutline.indexOf('<svg')).replaceAll('currentColor', '#005cff');

const pdfColors = {
  ink: '#1f2937',
  muted: '#64748b',
  navy: '#152238',
  border: '#dce3eb',
};
const excelColors = {
  ink: 'FF1F2937',
  muted: 'FF64748B',
  navy: 'FF152238',
  blue: 'FF005CFF',
  border: 'FFDCE3EB',
  stripe: 'FFF3F6FA',
  white: 'FFFFFFFF',
};
const currencyFormat = new Intl.NumberFormat('es-EC', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
const numberFormat = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });
const filenameDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'UTC',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export interface ReportChartImage {
  title: string;
  png: string;
  width: number;
  height: number;
}

function percentage(value: number): string {
  return `${numberFormat.format(value)} %`;
}

function generatedDate(date: Date): string {
  return new Intl.DateTimeFormat('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function outputFilename(period: ReportPeriod, extension: string, date: Date): string {
  return `naviport-reporte-${period}-${filenameDateFormat.format(date)}.${extension}`;
}

function makePdfTable(title: string, headers: string[], rows: string[][], widths: Array<string | number>): Content {
  const body: TableCell[][] = [
    [{ text: title, style: 'tableTitle', colSpan: headers.length }, ...headers.slice(1).map(() => '')],
    headers.map((text) => ({ text, style: 'tableHeader' })),
    ...rows.map((row) => row.map((text, index) => ({
      text,
      alignment: index === 0 ? 'left' as const : 'right' as const,
    }))),
  ];
  return {
    table: { headerRows: 2, keepWithHeaderRows: 1, dontBreakRows: true, widths, body },
    layout: 'lightHorizontalLines',
    margin: [0, 10, 0, 0],
  };
}

function emptySection(title: string, text: string): Content {
  return { unbreakable: true, stack: [{ text: title, style: 'section' }, { text, style: 'empty' }] };
}

function createWorksheet(
  workbook: Workbook,
  name: string,
  title: string,
  periodLabel: string,
  generatedAt: Date,
  headers: string[],
  widths: number[],
): Worksheet {
  const worksheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  worksheet.mergeCells(1, 1, 1, headers.length);
  const titleCell = worksheet.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16, color: { argb: excelColors.white } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: excelColors.navy } };
  titleCell.alignment = { vertical: 'middle' };
  worksheet.getRow(1).height = 30;

  worksheet.getCell(2, 1).value = 'Periodo';
  worksheet.getCell(2, 2).value = periodLabel;
  worksheet.getCell(3, 1).value = 'Generado';
  worksheet.getCell(3, 2).value = generatedAt;
  worksheet.getCell(3, 2).numFmt = 'dd/mm/yyyy hh:mm';
  for (const rowNumber of [2, 3]) {
    worksheet.getCell(rowNumber, 1).font = { bold: true, color: { argb: excelColors.muted } };
  }

  const headerRow = worksheet.getRow(5);
  headers.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = header;
    cell.font = { bold: true, color: { argb: excelColors.white } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: excelColors.blue } };
    cell.alignment = { vertical: 'middle', horizontal: index === 0 ? 'left' : 'right' };
    worksheet.getColumn(index + 1).width = widths[index];
  });
  headerRow.height = 24;
  worksheet.autoFilter = {
    from: { row: 5, column: 1 },
    to: { row: 5, column: headers.length },
  };
  worksheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return worksheet;
}

function styleWorksheetRows(worksheet: Worksheet): void {
  for (let rowNumber = 6; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    row.height = 21;
    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cell.alignment = { vertical: 'middle', horizontal: columnNumber === 1 ? 'left' : 'right' };
      cell.font = { color: { argb: excelColors.ink } };
      cell.border = { bottom: { style: 'thin', color: { argb: excelColors.border } } };
      if (rowNumber % 2 === 0) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: excelColors.stripe } };
      }
    });
  }
}

@Injectable({ providedIn: 'root' })
export class ReportExportService {
  async createPdf(
    report: ReportData, periodLabel: string, totalViajes: number, chart?: ReportChartImage,
    sections: readonly PdfSection[] = pdfSections.map(item => item.id),
  ): Promise<DownloadableFile> {
    if (!sections.length) throw new Error('Selecciona al menos una sección del PDF.');
    const [pdfMakeModule, { default: virtualFileSystem }] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/vfs_fonts'),
    ]);
    const pdfMake = ('default' in pdfMakeModule
      ? pdfMakeModule.default
      : pdfMakeModule) as typeof import('pdfmake/build/pdfmake');
    pdfMake.addVirtualFileSystem(virtualFileSystem);

    const now = new Date();
    const monthlyRows = report.evolucionIngresos.map((month) => [
      `${month.mes} ${month.anio}`,
      currencyFormat.format(month.ingresosUSD),
      currencyFormat.format(month.costoOperativoUSD),
    ]);
    const routeRows = report.cargaPorRuta.map((route) => [
      route.ruta,
      `${numberFormat.format(route.toneladas)} t`,
      numberFormat.format(route.viajes),
    ]);
    const summaryRows = [
      ['Ingresos', currencyFormat.format(report.ingresosUSD)],
      ['Costos operativos', currencyFormat.format(report.costoOperativoUSD)],
      ['Margen operativo', currencyFormat.format(report.margenOperativoUSD)],
      ['Margen sobre ingresos', percentage(report.margenPorcentaje)],
      ['Viajes completados', numberFormat.format(report.viajesCompletados)],
      ['Puntualidad', totalViajes ? percentage(report.puntualidad) : 'Sin datos'],
    ];
    const chartContent: Content[] = chart ? [{
      unbreakable: true,
      stack: [
        { text: chart.title, style: 'section' },
        { image: chart.png, fit: [500, 200] },
      ],
    }] : [];
    const content: Content[] = [
      { text: 'Reporte operativo', style: 'title' },
      { text: `Fechas de salida · ${periodLabel}`, style: 'subtitle' },
    ];
    if (sections.includes('resumen')) {
      content.push(makePdfTable('Resumen ejecutivo', ['Indicador', 'Resultado'], summaryRows, ['*', 'auto']));
    }
    if (sections.includes('evolucion')) {
      content.push(...chartContent, monthlyRows.length
        ? makePdfTable('Evolución mensual', ['Mes', 'Ingresos', 'Costos'], monthlyRows, ['*', 'auto', 'auto'])
        : emptySection('Evolución mensual', 'No hay datos mensuales para el periodo.'));
    }
    if (sections.includes('rutas')) {
      content.push(routeRows.length
        ? makePdfTable('Carga por ruta', ['Ruta', 'Toneladas', 'Viajes'], routeRows, ['*', 'auto', 'auto'])
        : emptySection('Carga por ruta', 'No hay carga por ruta en este periodo.'));
    }

    const document: TDocumentDefinitions = {
      info: {
        title: `NaviPort · Reporte operativo · ${periodLabel}`,
        author: 'NaviPort',
        subject: 'Resumen de operación naviera',
      },
      pageSize: 'A4',
      pageMargins: [40, 70, 40, 56],
      header: {
        stack: [
          {
            columns: [
              { svg: reportLogo, width: 19, height: 19 },
              { text: 'NaviPort', style: 'brand', margin: [5, 3, 0, 0] },
              { text: periodLabel, style: 'pageMeta', alignment: 'right', margin: [0, 5, 0, 0] },
            ],
          },
          { canvas: [{ type: 'line', x1: 0, x2: 515, y1: 0, y2: 0, lineColor: pdfColors.border }], margin: [0, 8, 0, 0] },
        ],
        margin: [40, 24, 40, 0],
      },
      footer: (currentPage, pageCount) => ({
        columns: [
          { text: `Documento generado ${generatedDate(now)}`, style: 'footer' },
          { text: `Página ${currentPage} de ${pageCount}`, style: 'footer', alignment: 'right' },
        ],
        margin: [40, 0, 40, 24],
      }),
      content,
      defaultStyle: { font: 'Roboto', fontSize: 9, color: pdfColors.ink },
      styles: {
        brand: { bold: true, color: pdfColors.navy, fontSize: 11 },
        pageMeta: { color: pdfColors.muted, fontSize: 8, bold: true },
        title: { bold: true, color: pdfColors.navy, fontSize: 23, margin: [0, 0, 0, 6] },
        subtitle: { color: pdfColors.muted, fontSize: 9, margin: [0, 0, 0, 16] },
        section: { bold: true, color: pdfColors.navy, fontSize: 13, margin: [0, 16, 0, 8] },
        tableHeader: { bold: true, color: '#ffffff', fillColor: pdfColors.navy },
        tableTitle: { bold: true, color: pdfColors.navy, fontSize: 13, margin: [0, 3, 0, 4] },
        empty: { color: pdfColors.muted, italics: true, margin: [0, 2, 0, 8] },
        footer: { color: pdfColors.muted, fontSize: 8 },
      },
    };

    const blob = await pdfMake.createPdf(document).getBlob();
    return { blob, filename: outputFilename(report.periodo, 'pdf', now) };
  }

  async createExcel(report: ReportData, periodLabel: string, totalViajes: number, chart?: ReportChartImage): Promise<DownloadableFile> {
    const { Workbook } = await import('exceljs');
    const workbook = new Workbook();
    const now = new Date();
    workbook.creator = 'NaviPort';
    workbook.created = now;
    workbook.modified = now;
    workbook.subject = `Reporte operativo · ${periodLabel}`;
    workbook.title = 'Reporte operativo NaviPort';

    const summary = createWorksheet(
      workbook, 'Resumen', 'NaviPort · Reporte operativo', periodLabel, now,
      ['Indicador', 'Valor', 'Unidad', 'Detalle'], [30, 20, 14, 34],
    );
    const addSummaryRow = (
      label: string,
      value: number | string,
      unit: string,
      detail: string,
      numberFormat?: string,
    ) => {
      const row = summary.addRow([label, value, unit, detail]);
      if (numberFormat) row.getCell(2).numFmt = numberFormat;
    };
    addSummaryRow('Ingresos', report.ingresosUSD, 'USD', periodLabel, '#,##0.00;[Red]-#,##0.00');
    addSummaryRow('Costos operativos', report.costoOperativoUSD, 'USD', periodLabel, '#,##0.00;[Red]-#,##0.00');
    addSummaryRow('Margen operativo', report.margenOperativoUSD, 'USD', periodLabel, '#,##0.00;[Red]-#,##0.00');
    addSummaryRow('Margen sobre ingresos', report.margenPorcentaje / 100, '%', periodLabel, '0.0%');
    addSummaryRow('Viajes completados', report.viajesCompletados, 'viajes', periodLabel, '#,##0');
    addSummaryRow(
      'Puntualidad',
      totalViajes ? report.puntualidad / 100 : 'Sin datos',
      totalViajes ? '%' : '',
      totalViajes ? `${numberFormat.format(totalViajes)} viajes analizados` : 'Sin viajes en el periodo',
      totalViajes ? '0.0%' : undefined,
    );
    styleWorksheetRows(summary);

    const evolution = createWorksheet(
      workbook, 'Evolución mensual', 'Evolución de ingresos y costos', periodLabel, now,
      ['Mes', 'Año', 'Ingresos (USD)', 'Costos (USD)'], [24, 12, 22, 22],
    );
    for (const month of report.evolucionIngresos) {
      const row = evolution.addRow([month.mes, month.anio, month.ingresosUSD, month.costoOperativoUSD]);
      row.getCell(2).numFmt = '0';
      row.getCell(3).numFmt = '#,##0.00;[Red]-#,##0.00';
      row.getCell(4).numFmt = '#,##0.00;[Red]-#,##0.00';
    }
    const evolutionNote = evolution.addRow([
      'Nota',
      'La puntualidad mensual no se incluye porque el servicio no informa el tamaño de muestra por mes.',
    ]);
    evolution.mergeCells(evolutionNote.number, 2, evolutionNote.number, 4);
    styleWorksheetRows(evolution);
    evolutionNote.font = { italic: true, color: { argb: excelColors.muted } };
    evolutionNote.alignment = { wrapText: true, vertical: 'middle' };
    evolutionNote.height = 32;

    const routes = createWorksheet(
      workbook, 'Carga por ruta', 'Carga y viajes por ruta', periodLabel, now,
      ['Ruta', 'Toneladas (t)', 'Viajes'], [42, 22, 18],
    );
    for (const route of report.cargaPorRuta) {
      const row = routes.addRow([route.ruta, route.toneladas, route.viajes]);
      row.getCell(2).numFmt = '#,##0.00';
      row.getCell(3).numFmt = '#,##0';
    }
    styleWorksheetRows(routes);

    if (chart) {
      const worksheet = workbook.addWorksheet('Gráfica', {
        pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
      });
      worksheet.getCell('A1').value = chart.title;
      worksheet.getCell('A1').font = { bold: true, size: 16 };
      worksheet.getCell('A2').value = 'Evolución mensual · USD';
      const image = workbook.addImage({ base64: chart.png, extension: 'png' });
      const scale = Math.min(840 / chart.width, 320 / chart.height, 1);
      worksheet.addImage(image, { tl: { col: 0, row: 3 }, ext: { width: chart.width * scale, height: chart.height * scale } });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([new Uint8Array(buffer)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    return { blob, filename: outputFilename(report.periodo, 'xlsx', now) };
  }
}
