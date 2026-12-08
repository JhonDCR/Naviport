import { describe, expect, it } from 'vitest';
import { mapApiShipment } from './client-shipment.mapper';

describe('mapApiShipment', () => {
  it('maps retrasado, programado, en aduana, entregado, and en ruta statuses', () => {
    expect(
      mapApiShipment({
        id: '1',
        codigoContenedor: '#C1',
        viaje: { estado: 'retrasado', diasRestantes: 0, llegadaEstimada: '2026-01-10T12:00:00.000Z' },
      }).status,
    ).toBe('RETRASADO');

    expect(
      mapApiShipment({
        id: '2',
        codigoContenedor: '#C2',
        viaje: { estado: 'programado', diasRestantes: 10, llegadaEstimada: '2026-12-20T12:00:00.000Z' },
      }).status,
    ).toBe('PROGRAMADO');

    expect(
      mapApiShipment({
        id: '3',
        codigoContenedor: '#C3',
        viaje: { estado: 'en_ruta', diasRestantes: 2, llegadaEstimada: '2026-12-20T12:00:00.000Z' },
        eventos: [{ estado: 'En aduana Guayaquil' }],
      }).status,
    ).toBe('EN ADUANA');

    expect(
      mapApiShipment({
        id: '4',
        codigoContenedor: '#C4',
        viaje: { estado: 'finalizado', diasRestantes: 0, llegadaEstimada: '2026-12-01T12:00:00.000Z' },
      }).status,
    ).toBe('ENTREGADO');

    expect(
      mapApiShipment({
        id: '5',
        codigoContenedor: '#C5',
        viaje: { estado: 'en_ruta', diasRestantes: 4, llegadaEstimada: '2026-12-20T12:00:00.000Z' },
      }).status,
    ).toBe('EN RUTA');
  });

  it('formats delayed overdue etaText as Demorado (...) instead of 0 días (...)', () => {
    const mapped = mapApiShipment({
      id: '10',
      codigoContenedor: '#C10',
      viaje: {
        estado: 'retrasado',
        diasRestantes: 0,
        llegadaEstimada: '2026-01-10T12:00:00.000Z',
      },
    });

    expect(mapped.status).toBe('RETRASADO');
    expect(mapped.etaText.startsWith('Demorado (')).toBe(true);
    expect(mapped.etaText.startsWith('0 días')).toBe(false);
  });
});
