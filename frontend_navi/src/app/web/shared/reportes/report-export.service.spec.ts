import { describe, expect, it } from 'vitest';
import { ReportExportService } from './report-export.service';
import type { ReportData } from './report.models';

const report: ReportData = {
  periodo: 'mes',
  ingresosUSD: 1800,
  costoOperativoUSD: 800,
  margenOperativoUSD: 1000,
  margenPorcentaje: 55.5,
  viajesCompletados: 5,
  puntualidad: 80,
  evolucionIngresos: [
    { mes: 'Enero', anio: 2026, ingresosUSD: 1800, costoOperativoUSD: 800, puntualidad: 80 },
  ],
  cargaPorRuta: [{ ruta: 'Guayaquil → Callao', toneladas: 12, viajes: 2 }],
};

const exportTimeoutMs = 15_000;

describe('ReportExportService', () => {
  it('builds a PDF file from the report data', async () => {
    const file = await new ReportExportService().createPdf(report, 'Último mes', 2);
    expect(file.blob.type).toBe('application/pdf');
    expect(file.filename).toMatch(/\.pdf$/);
  }, exportTimeoutMs);

  it('paginates an extended route table in the generated PDF', async () => {
    const routes = Array.from({ length: 72 }, (_, index) => ({
      ruta: `Puerto ${index + 1} → Guayaquil`, toneladas: 40, viajes: 2,
    }));
    const service = new ReportExportService();
    const file = await service.createPdf({ ...report, cargaPorRuta: routes }, 'Último mes', 144);
    const pdf = new TextDecoder().decode(await file.blob.arrayBuffer());

    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page\b/g)?.length).toBeGreaterThan(1);
    const selected = await service.createPdf({ ...report, cargaPorRuta: routes }, 'Último mes', 144, undefined, ['resumen']);
    const summary = new TextDecoder().decode(await selected.blob.arrayBuffer());
    expect(summary.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  }, exportTimeoutMs);

  it('creates a formatted workbook with summary, evolution, and route data', async () => {
    const file = await new ReportExportService().createExcel(report, 'Último mes', 2);
    expect(file.blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const { Workbook } = await import('exceljs');
    const workbook = new Workbook();
    await workbook.xlsx.load(await file.blob.arrayBuffer());

    expect(workbook.worksheets.map(({ name }) => name)).toEqual([
      'Resumen',
      'Evolución mensual',
      'Carga por ruta',
    ]);
    expect(workbook.getWorksheet('Resumen')?.getCell('B6').value).toBe(1800);
    expect(workbook.getWorksheet('Evolución mensual')?.getCell('A6').value).toBe('Enero');
    expect(workbook.getWorksheet('Carga por ruta')?.getCell('A6').value).toBe('Guayaquil → Callao');
  }, exportTimeoutMs);
});
