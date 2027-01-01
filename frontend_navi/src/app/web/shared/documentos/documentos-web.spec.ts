import { describe, expect, it } from 'vitest';
import type { Quote } from '../cotizaciones/quotes.page';
import type { Incidente } from '../incidentes/incidente';
import { cotizacionDocumento } from './cotizacion-pdf';
import { incidenteDocumento } from './incidente-pdf';
import { tableroDocumento, tableroPdf, type DatosTablero } from './tablero-pdf';

const generado = new Date('2026-12-22T15:00:00Z');
/** El formato de moneda separa con espacio duro; aquí se compara el texto que se lee. */
const cuerpo = (documento: { content: unknown }) => JSON.stringify(documento.content).replaceAll('\u00a0', ' ');

const incidente = {
  _id: '66f0a1b2c3d4e5f677653f32', tipo: 'averia', gravedad: 'alta', estado: 'abierto', descripcion: 'Precinto roto al descargar.',
  fecha: '2026-11-27T08:48:00Z', viajeId: { _id: '1', codigo: 'V-2026-014' }, buqueId: { _id: '2', nombre: 'Pacific Star II' }, codigoContenedor: '#CN-7741',
} as unknown as Incidente;

const cotizacion: Quote = {
  _id: '66f0a1b2c3d4e5f657afd285', origen: 'Shanghai', destino: 'Guayaquil', tipo: 'seco', cantidad: 2, estado: 'aprobada',
  montoUSD: 2500, mensaje: 'Precio válido por 15 días.', createdAt: '2026-12-01T10:00:00Z', decididoEn: '2026-12-02T10:00:00Z',
};

const tablero: DatosTablero = {
  nombre: 'Operación', filtros: 'Miami → Guayaquil', viajes: 3, autor: 'Gerencia General',
  bloques: [
    { titulo: 'Carga movilizada', detalle: 'Indicador', cifras: [{ etiqueta: 'Carga movilizada', valor: '120 t' }] },
    { titulo: 'Rutas', detalle: 'Columnas', tabla: { encabezados: ['Concepto', 'Valor'], derecha: [1], filas: [['Miami → Guayaquil', '3 viajes']] } },
    { titulo: 'Estado de los viajes', detalle: 'Anillo', tabla: { encabezados: ['Concepto', 'Valor'], derecha: [1], filas: [] } },
  ],
};

describe('documentos PDF de la web', () => {
  it('incidente: folio, estado, responsables y validación', async () => {
    const texto = cuerpo(await incidenteDocumento(incidente, 'Elena Vásquez', generado));
    for (const dato of ['INFORME DE INCIDENTE', 'INC-77653F32', 'Abierto', 'Precinto roto al descargar.', 'V-2026-014', 'Pacific Star II', '#CN-7741', 'Elena Vásquez', 'HUELLA DEL DOCUMENTO']) {
      expect(texto).toContain(dato);
    }
  });

  it('cotización: precio por contenedor, total y condiciones', async () => {
    const texto = cuerpo(await cotizacionDocumento(cotizacion, { label: 'Por aceptar', tono: 'neutro' }, 'Gary Industries', generado));
    for (const dato of ['COTIZACIÓN DE FLETE', 'COT-57AFD285', 'Por aceptar', 'Gary Industries', 'USD 1.250,00', 'USD 2.500,00', 'Precio válido por 15 días.']) {
      expect(texto).toContain(dato);
    }
  });

  it('tablero: filtros, indicadores juntos y una sección por gráfica, sin caracteres que la fuente no tiene', async () => {
    const texto = cuerpo(await tableroDocumento(tablero, generado));
    expect(texto).toMatch(/TAB-20261222-[0-9A-F]{4}/);
    for (const dato of ['INFORME DE TABLERO', 'Carga movilizada', '120 t', 'RUTAS', 'Miami – Guayaquil', 'Sin datos para estos filtros.', 'Gerencia General']) {
      expect(texto).toContain(dato);
    }
    expect(texto).not.toContain('→');
  });

  it('una sola gráfica usa el mismo documento, con su propio folio', async () => {
    const texto = cuerpo(await tableroDocumento({ ...tablero, bloques: [tablero.bloques[1]] }, generado));
    expect(texto).toContain('INFORME DE GRÁFICA');
    expect(texto).toMatch(/GRA-20261222-/);
  });

  it('genera un archivo PDF con el nombre del tablero', async () => {
    const archivo = await tableroPdf(tablero);
    expect(archivo.blob.type).toBe('application/pdf');
    expect(archivo.filename).toMatch(/^naviport-operacion-\d{4}-\d{2}-\d{2}\.pdf$/);
  }, 15_000);
});
