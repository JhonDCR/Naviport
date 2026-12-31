import { describe, expect, it } from 'vitest';
import { arrivalNote, shipmentProgress, shipmentRoute, shipmentState, type Viaje } from './envio';

const viaje: Viaje = { id: 'v1', codigo: 'V-1', buque: 'Buque', origen: 'Miami (Puerto - USA)', destino: 'N/A', estado: 'en_ruta' };
const now = Date.parse('2026-12-09T15:00:00-05:00');
const at = (value: string) => Date.parse(value);

describe('envío', () => {
  it('describe la llegada según el día de Ecuador, no por horas', () => {
    expect(arrivalNote(at('2026-12-09T23:30:00-05:00'), 'en_ruta', now)).toBe('Llega hoy');
    expect(arrivalNote(at('2026-12-10T00:30:00-05:00'), 'en_ruta', now)).toBe('Llega mañana');
    expect(arrivalNote(at('2026-12-14T08:00:00-05:00'), 'en_ruta', now)).toBe('Llega en 5 días');
    expect(arrivalNote(at('2026-12-02T08:00:00-05:00'), 'retrasado', now)).toBe('Se esperaba hace 7 días');
    expect(arrivalNote(at('2026-12-02T08:00:00-05:00'), 'finalizado', now)).toBe('');
    expect(arrivalNote(null, 'en_ruta', now)).toBe('');
  });

  it('calcula el avance por fechas y nunca lo da por completo antes de la entrega', () => {
    const start = at('2026-12-01T00:00:00Z');
    expect(shipmentProgress(viaje, start, at('2026-12-02T00:00:00Z'), now)).toBe(.95);
    expect(shipmentProgress({ ...viaje, estado: 'programado' }, start, now, now)).toBe(0);
    expect(shipmentProgress({ ...viaje, estado: 'finalizado' }, null, null, now)).toBe(1);
    expect(shipmentProgress(viaje, null, now, now)).toBeNull();
    expect(shipmentProgress({ ...viaje, id: null }, start, now, now)).toBeNull();
  });

  it('usa textos claros cuando faltan datos', () => {
    expect(shipmentRoute(viaje)).toBe('Miami → Destino por confirmar');
    expect(shipmentState({ ...viaje, id: null })).toBe('Sin viaje asignado');
    expect(shipmentState(null)).toBe('Sin viaje asignado');
  });
});
