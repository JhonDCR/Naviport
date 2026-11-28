import { afterEach, describe, expect, it, vi } from 'vitest';
import { GerenteReportesExportService } from './gerente-reportes-export.service';
import type { ReportData } from './gerente-reportes.models';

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

describe('GerenteReportesExportService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a PDF download from the report data', async () => {
    let exportedBlob: Blob | undefined;
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      exportedBlob = blob as Blob;
      return 'blob:pdf-report';
    });
    const service = new GerenteReportesExportService();

    await service.exportPdf(report, 'Último mes', 2);

    expect(createObjectUrl).toHaveBeenCalledOnce();
    expect(exportedBlob?.type).toBe('application/pdf');
  });

  it('creates a formatted workbook with summary, evolution, and route data', async () => {
    let exportedBlob: Blob | undefined;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      exportedBlob = blob as Blob;
      return 'blob:excel-report';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const service = new GerenteReportesExportService();

    await service.exportExcel(report, 'Último mes', 2);

    expect(exportedBlob?.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const { Workbook } = await import('exceljs');
    const workbook = new Workbook();
    await workbook.xlsx.load(await exportedBlob!.arrayBuffer());

    expect(workbook.worksheets.map(({ name }) => name)).toEqual([
      'Resumen',
      'Evolución mensual',
      'Carga por ruta',
    ]);
    expect(workbook.getWorksheet('Resumen')?.getCell('B6').value).toBe(1800);
    expect(workbook.getWorksheet('Evolución mensual')?.getCell('A6').value).toBe('Enero');
    expect(workbook.getWorksheet('Carga por ruta')?.getCell('A6').value).toBe('Guayaquil → Callao');
  });
});
