import { describe, expect, it } from 'vitest';
import { auditAction, auditSource, fleetSource, operationRows, tripSource, userNames } from './operation-sources';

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
    expect(userFilter?.label).toBe('Usuario');
    expect(userFilter?.match({ usuarioId: '672f0b9f91a24d0012ab34ce' }, '672f0b')).toBe(true);
    expect(userFilter?.match({ usuarioId: '672f0b9f91a24d0012ab34ce' }, 'otro')).toBe(false);
    expect(userFilter?.match({}, 'undefined')).toBe(false);
    expect(userFilter?.match({ usuarioId: 'x', usuarioNombre: 'Elena Vásquez' }, 'elena')).toBe(true);
  });

  it('muestra la acción en lenguaje natural y el nombre de la cuenta', () => {
    const [row] = operationRows([{ accion: 'CREAR_VIAJES', usuarioId: 'u1', entidad: 'viajes', fecha: '2026-12-09T15:30:00Z' }],
      auditSource, userNames([{ _id: 'u1', nombre: 'Ana Ruiz', correo: 'ana@naviport.com' }]));
    expect(row.cells.slice(0, 3)).toEqual(['Creó un viaje', 'Ana Ruiz', 'Viajes']);
    expect(row.cells[4]).toContain('10:30');
    expect(auditAction('GUARDAR_BORRADORES')).toBe('Guardó tableros');
    expect(auditAction('ALGO_NUEVO')).toBe('Algo nuevo');
  });
});
