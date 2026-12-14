import { describe, expect, it } from 'vitest';
import { etaLabel, summarizeContainer } from './container-lookup';

const now = Date.parse('2026-12-14T12:00:00.000Z');
const carga = {
  codigoContenedor: '#CN-9823',
  tipo: 'Seco',
  pesoToneladas: 24.5,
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
      code: '#CN-9823', cargo: 'Seco · 24.5 t', vessel: 'Maersk Horizon', route: 'Shanghai → Guayaquil', status: 'En tránsito', eta: 'Llega en 3 días',
    });
  });

  it('no confunde códigos parecidos y tolera cargas sin viaje', () => {
    expect(summarizeContainer([carga], '#CN-98', now)).toBeNull();
    expect(summarizeContainer([{ codigoContenedor: 'MSCU1234567', viajeId: null }], 'MSCU1234567', now)).toMatchObject({
      route: 'Sin viaje asignado', status: 'Sin viaje asignado', cargo: 'Carga registrada',
    });
  });
});

describe('etaLabel', () => {
  it('explica fechas pasadas, de hoy y ausentes', () => {
    expect(etaLabel('2026-12-02T08:00:00.000Z', 'en_ruta', now)).toBe('Llegada prevista vencida');
    expect(etaLabel('2026-12-14T20:00:00.000Z', 'en_ruta', now)).toBe('Llega en 1 día');
    expect(etaLabel('2026-12-14T08:00:00.000Z', 'en_ruta', now)).toBe('Llega hoy');
    expect(etaLabel(null, 'programado', now)).toBe('Llegada por confirmar');
    expect(etaLabel('2026-12-02T08:00:00.000Z', 'finalizado', now)).toBe('Entregado');
  });
});
