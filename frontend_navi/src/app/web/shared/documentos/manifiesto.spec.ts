import { describe, expect, it } from 'vitest';
import { brand } from '../ui/brand';
import { isManifiesto, manifiestoTexto, type ManifiestoBL } from './manifiesto';
import { manifiestoDocumento } from './manifiesto-pdf';

const bl: ManifiestoBL = {
  numeroDocumento: 'BL-CN-9823', fechaEmision: '2026-12-01T12:00:00Z', partidaArancelaria: '8471.30', estadoAduana: 'en_revision',
  consignatario: { nombre: 'Ana', empresa: 'Gary Industries', ruc: '0992345678001', direccionLegal: 'Guayaquil' },
  contenedor: { codigo: '#CN-9823', tipo: 'seco', pesoToneladas: 24.5, numeroPrecinto: 'N/A', valorFleteUSD: 1250 },
  embarque: { codigo: 'V-1', buque: 'Maersk Horizon', origen: 'Shanghai (Puerto - CHN)', destino: 'Guayaquil (Puerto - ECU)' },
  eventos: [
    { estado: 'desembarque_en_puerto', fecha: '2026-12-02T12:00:00Z', ubicacion: 'Guayaquil', completado: false },
    { estado: 'recogido', fecha: '2026-11-12T12:00:00Z', ubicacion: 'Suzhou', completado: true },
  ],
};

describe('manifiesto', () => {
  it('usa el documento formal: logo, folio, partes, hitos en orden y validación', async () => {
    const document = await manifiestoDocumento(bl);
    const body = JSON.stringify(document.content);

    expect(body).toContain(JSON.stringify(brand.logo).slice(1, -1));
    for (const value of ['MANIFIESTO DE CARGA', 'BL-CN-9823', 'Shanghai', 'Guayaquil', 'Maersk Horizon', '24,5', '(pendiente)', 'HUELLA DEL DOCUMENTO']) expect(body).toContain(value);
    expect(body.indexOf('Recogido')).toBeLessThan(body.indexOf('Desembarque en puerto'));
    expect(body).not.toContain('N/A');
    expect(document.footer).toBeTypeOf('function');
  });

  it('sin viaje ni hitos lo dice, en lugar de dejar huecos', async () => {
    const body = JSON.stringify((await manifiestoDocumento({ ...bl, embarque: null, eventos: undefined })).content);
    expect(body).toContain('Por confirmar');
    expect(body).toContain('Todavía no hay movimientos');
  });

  it('conserva la descarga en texto', async () => {
    const { blob, filename } = manifiestoTexto(bl);
    expect(filename).toBe('BL-CN-9823.txt');
    expect(await blob.text()).toContain('[PENDIENTE] desembarque_en_puerto');
  });

  it('rechaza respuestas incompletas', () => {
    expect(isManifiesto(bl)).toBe(true);
    expect(isManifiesto({ numeroDocumento: 'BL' })).toBe(false);
  });
});
