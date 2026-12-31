import { meters } from './contenedor-plano.component';

describe('meters', () => {
  it('convierte milímetros a metros con coma decimal y dos cifras', () => {
    expect(meters(5900)).toBe('5,90 m');
    expect(meters(12032)).toBe('12,03 m');
    expect(meters(2395)).toBe('2,40 m');
  });
});
