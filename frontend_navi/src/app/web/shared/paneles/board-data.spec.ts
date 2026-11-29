import { describe, expect, it } from 'vitest';
import { rowValue, routeSeriesLabels, stackedSegments, tripRow, widgetSeries, type Trip } from './board-data';

const currentMonth = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Guayaquil',
  year: 'numeric',
  month: '2-digit',
}).format(Date.now());

function voyage(overrides: Partial<Trip> = {}): Trip {
  return {
    codigo: 'V-1',
    estado: 'finalizado',
    fechas: {
      salida: `${currentMonth}-05T12:00:00-05:00`,
      llegadaEstimada: `${currentMonth}-08T12:00:00-05:00`,
      llegadaReal: `${currentMonth}-07T12:00:00-05:00`,
    },
    resumenCarga: { contenedores: 1, toneladas: 10 },
    finanzas: { ingresosEstimadosUSD: 100, costoOperativoUSD: 80 },
    origenId: { ciudad: 'Guayaquil' },
    destinoId: { ciudad: 'Callao' },
    ...overrides,
  };
}

describe('Métricas para el panel ejecutivo', () => {
  it('calcula puntualidad solo con viajes completados con fechas y agrega margen estimado', () => {
    const rows = [
      tripRow(voyage()),
      tripRow(voyage({
        codigo: 'V-2',
        fechas: {
          salida: `${currentMonth}-05T12:00:00-05:00`,
          llegadaEstimada: `${currentMonth}-08T12:00:00-05:00`,
          llegadaReal: `${currentMonth}-09T12:00:00-05:00`,
        },
        finanzas: { ingresosEstimadosUSD: 200, costoOperativoUSD: 250 },
      })),
      tripRow(voyage({
        codigo: 'V-3',
        estado: 'retrasado',
        fechas: { salida: `${currentMonth}-05T12:00:00-05:00`, llegadaEstimada: `${currentMonth}-08T12:00:00-05:00` },
        finanzas: { ingresosEstimadosUSD: 300, costoOperativoUSD: 100 },
      })),
    ];

    expect(widgetSeries(rows, 'kpi', 'ontime').total).toBe(50);
    expect(widgetSeries(rows, 'kpi', 'estimatedRevenue').total).toBe(600);
    expect(widgetSeries(rows, 'kpi', 'estimatedMargin').total).toBe(170);
    expect(widgetSeries(rows, 'kpi', 'monthTonnes').total).toBe(30);
    expect(widgetSeries(rows, 'kpi', 'activeTrips').total).toBe(1);
  });

  it('agrupa toneladas apiladas por ruta en lugar de por estado', () => {
    const first = tripRow(voyage());
    const sameRoute = tripRow(voyage({ codigo: 'V-2', resumenCarga: { contenedores: 1, toneladas: 15 } }));
    const otherRoute = tripRow(voyage({
      codigo: 'V-3',
      estado: 'en_ruta',
      origenId: { ciudad: 'Miami' },
      resumenCarga: { contenedores: 1, toneladas: 20 },
    }));

    const labels = routeSeriesLabels([first, sameRoute, otherRoute], 'tonnes');
    expect(stackedSegments([first, sameRoute, otherRoute], 'tonnes', true, labels)).toEqual({
      'Guayaquil → Callao': 25,
      'Miami → Callao': 20,
    });
    expect(stackedSegments([first, sameRoute], 'tonnes', true, labels)).toEqual({
      'Guayaquil → Callao': 25,
      'Miami → Callao': 0,
    });
    expect(rowValue(otherRoute, 'activeTrips')).toBe(1);
  });

  it('omite puntualidad cuando un viaje completado carece de fechas de llegada', () => {
    const complete = tripRow(voyage());
    const missingDates = tripRow(voyage({
      codigo: 'V-2',
      fechas: { salida: `${currentMonth}-05T12:00:00-05:00` },
    }));

    expect(widgetSeries([complete, missingDates], 'kpi', 'ontime').total).toBeNull();
  });
});
