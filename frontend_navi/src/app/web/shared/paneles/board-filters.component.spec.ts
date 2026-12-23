import { describe, expect, it } from 'vitest';
import type { Trip } from './board-data';
import { BoardFilters } from './board-filters.component';

const trip = (codigo: string, estado: Trip['estado']): Trip => ({ codigo, estado, origenId: { ciudad: 'Miami' }, destinoId: { ciudad: 'Guayaquil' } });
const trips = [trip('V-1', 'en_ruta'), trip('V-2', 'finalizado'), trip('V-3', 'en_ruta')];
const segment = { label: 'En ruta', codes: ['V-1', 'V-3'], source: 'dona' };

describe('BoardFilters: selección en una gráfica', () => {
  it('elegir otra vez el mismo segmento en la misma gráfica quita el filtro', () => {
    const filters = new BoardFilters();
    filters.toggle(segment);
    expect(filters.apply(trips).map(item => item.codigo)).toEqual(['V-1', 'V-3']);
    filters.toggle({ ...segment });
    expect(filters.selection()).toBeNull();
    expect(filters.apply(trips)).toHaveLength(3);
  });

  it('otro segmento, u otra gráfica con el mismo nombre, reemplaza la selección', () => {
    const filters = new BoardFilters();
    filters.toggle(segment);
    filters.toggle({ label: 'Completado', codes: ['V-2'], source: 'dona' });
    expect(filters.apply(trips).map(item => item.codigo)).toEqual(['V-2']);
    filters.toggle(segment);
    filters.toggle({ ...segment, source: 'barras' });
    expect(filters.selection()?.source).toBe('barras');
  });

  it('los filtros de la barra se aplican sin la selección, para la gráfica de origen', () => {
    const filters = new BoardFilters();
    filters.toggle({ label: 'V-1', codes: ['V-1'], source: 'tabla' });
    expect(filters.applyBase(trips)).toBe(trips);
    filters.state.set('en_ruta');
    expect(filters.applyBase(trips).map(item => item.codigo)).toEqual(['V-1', 'V-3']);
    expect(filters.apply(trips).map(item => item.codigo)).toEqual(['V-1']);
  });

  it('describe en una línea los filtros que encabezan el PDF', () => {
    const filters = new BoardFilters();
    expect(filters.describe()).toBe('Sin filtros');
    filters.range.set({ from: '2026-11-01', to: '2026-11-30' });
    filters.toggle(segment);
    expect(filters.describe()).toBe('01/11/2026 a 30/11/2026 · Selección: En ruta');
  });
});
