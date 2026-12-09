import { Workbook } from 'exceljs';
import { describe, expect, it } from 'vitest';
import { enviosExcel } from './envios-excel';

describe('enviosExcel', () => {
  it('genera título, contexto y una tabla con fechas reales', async () => {
    const { blob, filename } = await enviosExcel([{
      codigoContenedor: '#CN-1', tipo: 'Seco', origin: 'Shanghai', destination: 'Guayaquil', vessel: null,
      departure: Date.UTC(2026, 10, 15, 3), arrival: null, state: 'En ruta', tone: 'info',
    }], { client: 'Cliente de prueba', filter: 'En curso' }, Date.UTC(2026, 11, 9, 17));
    const workbook = new Workbook();
    await workbook.xlsx.load(await blob.arrayBuffer());
    const sheet = workbook.getWorksheet('Envíos')!;

    expect(filename).toBe('naviport-envios-2026-12-09.xlsx');
    expect(sheet.getCell('A1').value).toBe('NaviPort · Lista de envíos');
    expect(sheet.getCell('B2').value).toBe('Cliente de prueba');
    expect(sheet.getCell('B4').value).toBe('En curso (1 envío)');
    expect(sheet.getCell('A6').value).toBe('Contenedor');
    // Las 03:00 UTC del 15 son todavía el 14 en Ecuador.
    expect((sheet.getCell('F7').value as Date).toISOString()).toBe('2026-11-14T00:00:00.000Z');
    expect(sheet.getCell('G7').value).toBe('Por confirmar');
    expect(sheet.autoFilter).toBeTruthy();
  });
});
