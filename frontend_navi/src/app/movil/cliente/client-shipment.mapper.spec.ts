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

  it('legLabel names the current leg without repeating the status label', () => {
    const base = { id: '6', codigoContenedor: '#C6' };
    const enRuta = { estado: 'en_ruta', diasRestantes: 4, llegadaEstimada: '2026-12-20T12:00:00.000Z', buque: 'Maersk Horizon' };
    expect(mapApiShipment({ ...base, viaje: enRuta, eventos: [{ estado: 'En ruta' }] }).legLabel).toBe('En el mar');
    expect(mapApiShipment({ ...base, viaje: enRuta, eventos: [{ estado: 'Desembarque en puerto' }] }).legLabel)
      .toBe('Desembarque en puerto');
    expect(mapApiShipment({
      ...base,
      viaje: { estado: 'programado', salida: '2026-12-28T12:00:00.000Z', llegadaEstimada: '2027-01-20T12:00:00.000Z' },
    }).legLabel).toMatch(/^Zarpa el /);
    expect(mapApiShipment({ ...base, viaje: { estado: 'finalizado', llegadaEstimada: '2026-12-01T12:00:00.000Z' } }).legLabel)
      .toBe('Entrega completada');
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
    expect(mapped.etaText.startsWith('Con retraso')).toBe(true);
    expect(mapped.etaText.startsWith('0 días')).toBe(false);
  });

  it('calcula el avance con la regla del backend cuando el detalle no trae progreso', () => {
    const now = Date.parse('2026-12-10T00:00:00.000Z');
    const shipment = mapApiShipment({
      id: '9',
      codigoContenedor: '#C9',
      viaje: {
        estado: 'en_ruta',
        fechas: { salida: '2026-12-01T00:00:00.000Z', llegadaEstimada: '2026-12-21T00:00:00.000Z' },
        ultimaPosicion: { coordinates: [-110.5, 8.2] },
      },
    }, now);
    expect(shipment.progress).toBe(0.45);
    expect(shipment.position).toEqual([-110.5, 8.2]);
    expect(mapApiShipment({ id: '10', codigoContenedor: '#C10', viaje: { estado: 'en_ruta', progreso: 0.3 } }, now).progress).toBe(0.3);
  });

  it('no muestra «0 días» cuando la llegada prevista ya pasó y el viaje sigue abierto', () => {
    const now = Date.parse('2026-12-14T00:00:00.000Z');
    const shipment = mapApiShipment({
      id: '11',
      codigoContenedor: '#C11',
      viaje: { estado: 'en_ruta', diasRestantes: 0, fechas: { salida: '2026-11-15T00:00:00.000Z', llegadaEstimada: '2026-12-02T00:00:00.000Z' } },
    }, now);
    expect(shipment.arrivalOverdue).toBe(true);
    expect(shipment.progress).toBe(0.95);
    expect(shipment.etaText).toMatch(/por confirmar/);
    expect(shipment.etaText).not.toMatch(/0 días/);
  });

  it('deja el avance en cero mientras el embarque está programado', () => {
    const now = Date.parse('2026-12-14T00:00:00.000Z');
    const shipment = mapApiShipment({
      id: '12',
      codigoContenedor: '#C12',
      viaje: { estado: 'programado', progreso: 0.95, fechas: { salida: '2026-11-15T00:00:00.000Z', llegadaEstimada: '2026-12-02T00:00:00.000Z' } },
    }, now);
    expect(shipment.status).toBe('PROGRAMADO');
    expect(shipment.progress).toBe(0);
  });

  it('cierra el historial con el siguiente paso cuando todo lo registrado ya ocurrió', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    const shipment = mapApiShipment({
      id: '11', codigoContenedor: '#C11',
      viaje: { estado: 'en_ruta', destino: 'Guayaquil (Puerto Marítimo - Ecuador)', llegadaEstimada: '2026-12-26T15:00:00Z' },
      eventos: [{ estado: 'A bordo de buque', fecha: '2026-12-15T23:03:00Z', completado: true }],
    }, now);
    expect(shipment.timeline.at(-1)).toEqual({
      title: 'Arribo a Guayaquil',
      timestamp: 'Previsto · 26 dic 2026',
      description: 'Llegada estimada al puerto de destino.',
      state: 'pending',
    });
  });
});
