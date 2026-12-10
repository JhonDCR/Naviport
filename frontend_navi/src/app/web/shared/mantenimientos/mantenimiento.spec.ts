import { describe, expect, it } from 'vitest';
import { buque, ordenar, situacion, type Mantenimiento } from './mantenimiento';

const now = Date.parse('2026-12-09T12:00:00Z');
const item = (_id: string, programada: string, estado: Mantenimiento['estado'] = 'pendiente'): Mantenimiento =>
  ({ _id, tipo: 'preventivo', estado, fechas: { programada } });

describe('mantenimientos', () => {
  it('marca como vencido solo lo pendiente con fecha pasada', () => {
    expect(situacion(item('a', '2026-12-01T00:00:00Z'), now)).toBe('vencido');
    expect(situacion(item('b', '2026-12-20T00:00:00Z'), now)).toBe('pendiente');
    expect(situacion(item('c', '2026-12-01T00:00:00Z', 'completado'), now)).toBe('completado');
  });

  it('ordena por urgencia', () => {
    const items = [item('viejo', '2026-01-01', 'completado'), item('prox', '2026-12-20'), item('reciente', '2026-11-01', 'completado'), item('venc', '2026-12-01')];
    expect(ordenar(items, now).map(entry => entry._id)).toEqual(['venc', 'prox', 'reciente', 'viejo']);
  });

  it('admite un buque sin datos', () => {
    expect(buque({ ...item('a', ''), buqueId: undefined }).nombre).toBe('Buque sin asignar');
  });
});
