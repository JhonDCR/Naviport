import { describe, expect, it } from 'vitest';
import { auditSource, fleetSource, operationRows, tripSource } from './operation-sources';

describe('Fuentes de operación', () => {
  it('no rompe la tabla cuando una fila carece de código o columna principal', () => {
    const rows = operationRows([
      { _id: 'trip-1', codigo: '', estado: 'programado' },
      { _id: 'trip-2', codigo: 'V-2026-001', estado: 'en_ruta' },
    ], tripSource);

    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe('trip-1');
    expect(rows[0].cells[0]).toBe('—');
    expect(rows[1].cells[0]).toBe('V-2026-001');
  });

  it('conserva la validación para respuestas no válidas o filas sin identificador', () => {
    expect(() => operationRows(null, fleetSource)).toThrow('Invalid list response');
    expect(() => operationRows([{ nombre: 'MSC Irina' }], fleetSource)).toThrow('Invalid list row');
  });

  it('alinea el filtro de auditoría por usuarioId y tolera valores ausentes', () => {
    const userFilter = auditSource.filters?.find(filter => filter.key === 'usuarioId');
    expect(userFilter).toBeDefined();
    expect(userFilter?.label).toBe('ID de usuario');
    expect(userFilter?.match({ usuarioId: '672f0b9f91a24d0012ab34ce' }, '672f0b')).toBe(true);
    expect(userFilter?.match({ usuarioId: '672f0b9f91a24d0012ab34ce' }, 'otro')).toBe(false);
    expect(userFilter?.match({}, 'undefined')).toBe(false);
  });
});
