import { describe, expect, it } from 'vitest';
import { fleetSource, operationRows, tripSource } from './operation-sources';

describe('Fuentes de operación', () => {
  it('no rompe la tabla cuando una fila carece de código o columna principal', () => {
    const rows = operationRows([
      { _id: 'trip-1', codigo: '', estado: 'programado' },
      { _id: 'trip-2', codigo: 'V-2026-001', estado: 'en_ruta' },
    ], tripSource);

    expect(rows).toHaveLength(2);
    expect(rows.map(({ id, cells }) => [id, cells[0]])).toEqual([['trip-2', 'V-2026-001'], ['trip-1', '—']]);
  });

  it('conserva la validación para respuestas no válidas o filas sin identificador', () => {
    expect(() => operationRows(null, fleetSource)).toThrow('Invalid list response');
    expect(() => operationRows([{ nombre: 'MSC Irina' }], fleetSource)).toThrow('Invalid list row');
  });

  it('pone primero los viajes en curso y deja lo terminado de más reciente a más antiguo', () => {
    const viaje = (codigo: string, estado: string, llegadaEstimada: string) => ({ _id: codigo, codigo, estado, fechas: { llegadaEstimada } });
    expect(operationRows([
      viaje('viejo', 'finalizado', '2026-01-05'), viaje('reciente', 'finalizado', '2026-11-05'), viaje('futuro', 'programado', '2027-01-20'),
      viaje('lejos', 'en_ruta', '2027-01-09'), viaje('cerca', 'en_ruta', '2027-01-02'), viaje('tarde', 'retrasado', '2026-12-20'),
    ], tripSource).map(row => row.id)).toEqual(['tarde', 'cerca', 'lejos', 'futuro', 'reciente', 'viejo']);
  });
});
