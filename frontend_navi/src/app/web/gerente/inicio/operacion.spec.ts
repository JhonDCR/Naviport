import { describe, expect, it } from 'vitest';
import type { Trip } from '../../shared/paneles/board-data';
import { activeTrips, arrivalRows, busiestRoutes, occupancy, punctuality } from './operacion';

const now = Date.UTC(2026, 5, 15, 12);

describe('operación de Inicio', () => {
  it('calcula la puntualidad sobre los viajes iniciados', () => {
    const llegadaEstimada = '2026-06-10T10:00:00Z';
    const trips: Trip[] = [
      { codigo: 'V-1', estado: 'programado' },
      { codigo: 'V-2', estado: 'retrasado' },
      { codigo: 'V-3', estado: 'finalizado', fechas: { llegadaEstimada, llegadaReal: '2026-06-09T10:00:00Z' } },
      { codigo: 'V-4', estado: 'finalizado', fechas: { llegadaEstimada, llegadaReal: '2026-06-12T10:00:00Z' } },
      { codigo: 'V-5', estado: 'en_ruta', fechas: { llegadaEstimada: '2026-06-20T10:00:00Z' } },
      { codigo: 'V-6', estado: 'en_ruta', fechas: { llegadaEstimada: '2026-06-14T10:00:00Z' } },
    ];
    expect(punctuality(trips, now)).toEqual({ count: 2, total: 5, rate: 40 });
    expect(punctuality([{ codigo: 'V-1', estado: 'programado' }], now)).toEqual({ count: 0, total: 0, rate: null });
  });

  it('ordena las llegadas desde la más atrasada y explica cada una', () => {
    const rows = arrivalRows(activeTrips([
      { codigo: 'SIN', estado: 'en_ruta' },
      { codigo: 'PRONTO', estado: 'en_ruta', fechas: { llegadaEstimada: '2026-06-16T18:00:00Z' } },
      { codigo: 'TARDE', estado: 'en_ruta', fechas: { llegadaEstimada: '2026-06-10T12:00:00Z' } },
      { codigo: 'FIN', estado: 'finalizado' },
      { codigo: 'LLEGO', estado: 'retrasado', fechas: { llegadaReal: '2026-06-10T12:00:00Z' } },
    ]), now);
    expect(rows.map(row => [row.code, row.status, row.tone])).toEqual([
      ['TARDE', '5 días de atraso', 'danger'], ['PRONTO', 'Llega mañana', 'info'], ['SIN', 'Sin fecha prevista', 'info'],
    ]);
  });

  it('promedia la ocupación y suma contenedores por ruta', () => {
    const trip = (codigo: string, city: string, contenedores: number, toneladas?: number): Trip => ({
      codigo, estado: 'en_ruta', buqueId: { nombre: 'B', capacidadToneladas: 100 }, origenId: { ciudad: city },
      destinoId: { ciudad: 'Guayaquil' }, resumenCarga: { contenedores, toneladas },
    });
    const trips = [trip('A', 'Miami', 5, 50), trip('B', 'Miami', 5, 30), trip('C', 'Callao', 2)];
    expect(occupancy(trips)).toEqual({ count: 2, rate: 40 });
    expect(busiestRoutes(trips)).toEqual([
      { route: 'Miami → Guayaquil', containers: 10, share: 100 }, { route: 'Callao → Guayaquil', containers: 2, share: 20 },
    ]);
  });
});
