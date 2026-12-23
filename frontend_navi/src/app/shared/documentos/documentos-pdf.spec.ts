import { describe, expect, it } from 'vitest';
import type { Content, DynamicContent } from 'pdfmake/interfaces';
import { fechaHoraGuayaquil, huellaDocumento, piePagina, renderPdf, texto } from './documento-pdf';
import { type ManifiestoCarga, manifiestoPdf, observacionesManifiesto } from './manifiesto-pdf';
import { type ComprobantePago, comprobantePdf } from './comprobante-pdf';

const generado = new Date('2026-12-22T01:53:00.000Z');

const manifiesto: ManifiestoCarga = {
  numeroDocumento: 'BL-CN9823-2026',
  fechaEmision: '2026-12-09T15:30:00.000Z',
  partidaArancelaria: '8471.30.00',
  estadoAduana: 'pendiente',
  consignatario: { nombre: 'Gary Ruiz', empresa: 'Gary Industries', ruc: '0991234567001', direccionLegal: 'Av. 9 de Octubre 100, Guayaquil' },
  contenedor: { codigo: '#CN-9823', tipo: 'seco', pesoToneladas: 24.5, numeroPrecinto: 'PAC-889201', valorFleteUSD: 3480 },
  embarque: {
    codigo: 'BU-1234XYZ',
    buque: 'Maersk Horizon',
    imo: '9876543',
    capitan: 'L. Andrade',
    origen: 'Shanghai (Puerto de Shanghai - CHN)',
    destino: 'Guayaquil (Puerto Marítimo - ECU)',
    estado: 'en_ruta',
    fechas: { salida: '2026-12-09T08:00:00.000Z', llegadaEstimada: '2026-12-26T12:00:00.000Z' },
  },
  eventos: [
    { estado: 'Carga embarcada', ubicacion: 'Shanghai', fecha: '2026-12-09T08:00:00.000Z', completado: true },
    { estado: 'Arribo a Guayaquil', ubicacion: 'Guayaquil', fecha: '2026-12-26T12:00:00.000Z', completado: false },
  ],
};

const comprobante: ComprobantePago = {
  numero: 'REC-2026-0042',
  fechaEmision: '2026-12-21T22:10:00.000Z',
  referenciaPago: 'SIM-7F3A',
  montoUSD: 2050,
  aviso: 'Comprobante de un pago de prueba.',
  cliente: 'Gary Industries',
  origen: 'Shanghai',
  destino: 'Guayaquil',
  tipo: 'seco',
  cantidad: 2,
  simulado: true,
};

const textoDe = (valor: unknown): string => JSON.stringify(valor);

describe('documentos PDF móviles', () => {
  it('manifiesto: encabezado con folio y emisión en hora de Guayaquil, y todos los bloques', async () => {
    const def = await manifiestoPdf(manifiesto, { generado });
    const cuerpo = textoDe(def.content);

    expect(cuerpo).toContain('MANIFIESTO DE CARGA');
    expect(cuerpo).toContain('BL-CN9823-2026');
    expect(cuerpo).toContain('hora de Guayaquil');
    for (const bloque of ['PARTES', 'BUQUE Y VIAJE', 'DETALLE DE CONTENEDORES, PESOS Y PRECINTOS', 'PARTIDA ARANCELARIA', 'HISTORIAL DEL ENVÍO', 'OBSERVACIONES', 'FIRMA Y VALIDACIÓN']) {
      expect(cuerpo).toContain(bloque);
    }
    for (const dato of ['REMITENTE (EMBARCADOR)', 'CONSIGNATARIO', 'Gary Industries', 'Maersk Horizon', '#CN-9823', 'PAC-889201', 'Pendiente de declaración']) {
      expect(cuerpo).toContain(dato);
    }
    expect(def.pageSize).toBe('A4');
    expect(def.info?.title).toBe('Manifiesto de carga BL-CN9823-2026');
  });

  it('la emisión se muestra en hora de Guayaquil (UTC−5)', () => {
    // 15:30 UTC son las 10:30 en Guayaquil.
    expect(fechaHoraGuayaquil('2026-12-09T15:30:00.000Z')).toMatch(/10:30.*hora de Guayaquil/);
    expect(fechaHoraGuayaquil('no es fecha')).toBe('Por confirmar');
  });

  it('el pie numera las páginas y lleva el aviso de integridad en cada una', () => {
    const pie = piePagina({ titulo: 'Manifiesto de carga', folio: 'BL-1', huella: 'AAAA-BBBB-CCCC', generado }) as DynamicContent;
    const pagina2 = textoDe(pie(2, 3, { width: 595, height: 842, orientation: 'portrait' }) as Content);
    expect(pagina2).toContain('Página 2 de 3');
    expect(pagina2).toContain('AAAA-BBBB-CCCC');
    expect(pagina2).toContain('consulte el estado vigente');
  });

  it('las observaciones salen de los datos y no inventan nada', () => {
    const notas = observacionesManifiesto({ ...manifiesto, partidaArancelaria: 'N/A', contenedor: { ...manifiesto.contenedor, numeroPrecinto: 'N/A' } });
    expect(notas.some((n) => n.startsWith('Sin precinto registrado'))).toBe(true);
    expect(notas.some((n) => n.startsWith('Partida arancelaria por asignar'))).toBe(true);
    expect(notas.some((n) => n.includes('1 hito pendiente'))).toBe(true);
    expect(texto('N/A')).toBe('Por confirmar');
  });

  it('la huella cambia si cambia un dato y es estable para el mismo contenido', async () => {
    const a = await huellaDocumento(manifiesto);
    expect(a).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    expect(await huellaDocumento(manifiesto)).toBe(a);
    expect(await huellaDocumento({ ...manifiesto, estadoAduana: 'liberado' })).not.toBe(a);
  });

  it('comprobante: detalle del pago con total, marca de agua de prueba y validación', async () => {
    const def = await comprobantePdf(comprobante, { generado });
    const cuerpo = textoDe(def.content);
    expect(cuerpo).toContain('COMPROBANTE DE PAGO');
    expect(cuerpo).toContain('REC-2026-0042');
    expect(cuerpo).toContain('DETALLE DEL PAGO');
    expect(cuerpo).toContain('Aprobado (prueba)');
    expect(cuerpo).toMatch(/USD\s?2[.,]050[.,]00/);
    expect(cuerpo).toContain('FIRMA Y VALIDACIÓN');
    expect(textoDe(def.watermark)).toContain('PAGO DE PRUEBA');
  });

  it('genera un PDF real de varias páginas cuando el historial es largo', async () => {
    const largo: ManifiestoCarga = {
      ...manifiesto,
      eventos: Array.from({ length: 60 }, (_, i) => ({
        estado: `Hito ${i + 1}`, ubicacion: 'Pacífico', fecha: new Date(Date.UTC(2026, 11, 1, i)).toISOString(), completado: i < 50,
      })),
    };
    const blob = await renderPdf(await manifiestoPdf(largo, { generado }));
    const bytes = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
    expect(bytes.startsWith('%PDF-')).toBe(true);
    expect((bytes.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(1);
  }, 30000);
});
