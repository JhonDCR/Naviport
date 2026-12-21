import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tripRow, widgetSeries, type Trip } from './board-data';

describe('board-data ontime punctuality', () => {
  const now = Date.UTC(2026, 5, 15, 12, 0, 0);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const makeTrip = (overrides: Partial<Trip>): Trip => ({
    codigo: 'V-001',
    estado: 'en_ruta',
    fechas: {
      salida: '2026-06-10T10:00:00Z',
      llegadaEstimada: '2026-06-20T10:00:00Z',
    },
    ...overrides,
  });

  it('evaluates ontime for all started trips and returns null only for programado', () => {
    expect(tripRow(makeTrip({ estado: 'programado' })).ontime).toBeNull();
    expect(tripRow(makeTrip({ estado: 'retrasado' })).ontime).toBe(0);

    expect(tripRow(makeTrip({
      estado: 'finalizado',
      fechas: {
        salida: '2026-06-01T10:00:00Z',
        llegadaEstimada: '2026-06-10T10:00:00Z',
        llegadaReal: '2026-06-09T10:00:00Z',
      },
    })).ontime).toBe(100);

    expect(tripRow(makeTrip({
      estado: 'finalizado',
      fechas: {
        salida: '2026-06-01T10:00:00Z',
        llegadaEstimada: '2026-06-10T10:00:00Z',
        llegadaReal: '2026-06-11T10:00:00Z',
      },
    })).ontime).toBe(0);

    expect(tripRow(makeTrip({
      estado: 'finalizado',
      fechas: { salida: '2026-06-01T10:00:00Z' },
    })).ontime).toBe(100);

    expect(tripRow(makeTrip({
      estado: 'en_ruta',
      fechas: {
        salida: '2026-06-10T10:00:00Z',
        llegadaEstimada: '2026-06-20T10:00:00Z',
      },
    })).ontime).toBe(100);

    expect(tripRow(makeTrip({
      estado: 'en_ruta',
      fechas: {
        salida: '2026-06-10T10:00:00Z',
        llegadaEstimada: '2026-06-14T10:00:00Z',
      },
    })).ontime).toBe(0);
  });

  it('computes gauge series and description across started trips', () => {
    const rows = [
      tripRow(makeTrip({ codigo: 'V-1', estado: 'programado' })),
      tripRow(makeTrip({ codigo: 'V-2', estado: 'retrasado' })),
      tripRow(makeTrip({
        codigo: 'V-3',
        estado: 'en_ruta',
        fechas: { salida: '2026-06-10T10:00:00Z', llegadaEstimada: '2026-06-20T10:00:00Z' },
      })),
    ];

    const series = widgetSeries(rows, 'gauge', 'ontime');
    expect(series.description).toBe('Viajes en plazo sobre viajes iniciados');
    expect(series.eligible.length).toBe(2);
    expect(series.total).toBe(50);
  });
});
