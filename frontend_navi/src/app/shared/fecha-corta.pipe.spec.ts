import { fechaCorta, FechaCortaPipe, fechaYHora } from './fecha-corta.pipe';

describe('fechaCorta', () => {
  it('formatea en español y en hora de Guayaquil', () => {
    expect(fechaCorta('2026-12-21T15:00:00Z')).toBe('21 dic 2026');
    // 02:00 UTC del 1 de enero es todavía 31 de diciembre en Guayaquil (UTC−5).
    expect(fechaCorta('2027-01-01T02:00:00Z')).toBe('31 dic 2026');
  });

  it('devuelve texto vacío si no hay fecha válida', () => {
    expect(fechaCorta(null)).toBe('');
    expect(fechaCorta('')).toBe('');
    expect(fechaCorta('no es fecha')).toBe('');
    expect(new FechaCortaPipe().transform(undefined)).toBe('');
  });

  it('añade la hora de Guayaquil en 24 h', () => {
    expect(fechaYHora('2026-12-15T23:03:00Z')).toBe('15 dic 2026 · 18:03');
    expect(fechaYHora(undefined)).toBe('');
  });
});
