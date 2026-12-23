import { describe, expect, it } from 'vitest';
import { summarizeContainer } from './container-lookup';

const now = new Date('2026-12-14T12:00:00.000Z');
const carga = {
  codigoContenedor: '#CN-9823',
  tipo: 'Seco',
  pesoToneladas: 24.5,
  numeroPrecinto: '#MSK-4409',
  viajeId: {
    estado: 'en_ruta',
    fechas: { llegadaEstimada: '2026-12-17T08:00:00.000Z' },
    buqueId: { nombre: 'Maersk Horizon' },
    origenId: { ciudad: 'Shanghai', nombre: 'Terminal Yangshan' },
    destinoId: { ciudad: 'Guayaquil', nombre: 'Puerto Marítimo' },
  },
};

describe('summarizeContainer', () => {
  it('resume el contenedor que coincide aunque se lea sin «#» ni guion', () => {
    expect(summarizeContainer([carga], 'cn9823', now)).toEqual({
      code: 'CN-9823', status: 'En ruta', tone: 'es-mar', voyage: 'Maersk Horizon. Shanghái – Guayaquil', cargo: 'Seco, 24.5 t. Llega el 17 dic', seal: 'MSK-4409',
    });
  });

  it('dice los días de retraso y que el precinto no está registrado', () => {
    const tarde = { ...carga, numeroPrecinto: ' ', viajeId: { ...carga.viajeId, fechas: { llegadaEstimada: '2026-12-02T08:00:00.000Z' } } };
    expect(summarizeContainer([tarde], 'CN-9823', now)).toMatchObject({ cargo: 'Seco, 24.5 t. 12 días tarde', seal: null });
  });

  it('no confunde códigos parecidos y tolera cargas sin viaje', () => {
    expect(summarizeContainer([carga], '#CN-98', now)).toBeNull();
    expect(summarizeContainer([{ codigoContenedor: 'MSCU1234567', viajeId: null }], 'MSCU1234567', now)).toEqual({
      code: 'MSCU1234567', status: 'Sin viaje asignado', tone: '', voyage: '', cargo: '', seal: null,
    });
  });
});
