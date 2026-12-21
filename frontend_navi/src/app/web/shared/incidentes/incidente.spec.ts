import { describe, expect, it } from 'vitest';
import { consecuencias, nombreDe, ordenarIncidentes, type Incidente } from './incidente';

const incidente = (extra: Partial<Incidente>): Incidente =>
  ({ _id: 'i', tipo: 'averia', descripcion: '', gravedad: 'baja', estado: 'abierto', fecha: '2026-12-01', ...extra });

describe('incidentes', () => {
  it('pone primero lo abierto y más grave', () => {
    const list = [incidente({ _id: 'r', estado: 'resuelto', gravedad: 'alta' }), incidente({ _id: 'b' }), incidente({ _id: 'a', gravedad: 'alta' }), incidente({ _id: 'v', estado: 'en_revision' })];
    expect(ordenarIncidentes(list).map(item => item._id)).toEqual(['a', 'b', 'v', 'r']);
  });

  it('explica qué más cambia al resolver o reabrir', () => {
    expect(consecuencias(incidente({ gravedad: 'alta' }), 'resuelto')).toHaveLength(2);
    expect(consecuencias(incidente({ estado: 'resuelto', tipo: 'clima' }), 'abierto')).toEqual(['Se vuelve a generar su alerta.']);
    expect(consecuencias(incidente({}), 'en_revision')).toEqual([]);
  });

  it('nombra referencias completas, sueltas o ausentes', () => {
    expect(nombreDe({ codigo: 'V-1' })).toBe('V-1');
    expect(nombreDe('abc')).toBe('abc');
    expect(nombreDe(undefined)).toBe('—');
  });
});
