import { equipment, fit, mm } from './equipos';

const byId = (id: string) => equipment.find((item) => item.id === id)!;

describe('equipos: calculadora de encaje', () => {
  it('admite por la puerta un bulto alto en el High Cube pero no en el estándar', () => {
    const piece = [2200, 1200, 2400] as const;
    expect(fit(byId('40-standard-high-cube'), piece)).toBe('puerta');
    expect(fit(byId('40-standard'), piece)).toBe('no-cabe');
  });

  it('gira la pieza sobre el piso y distingue la puerta del techo abierto', () => {
    const tall = [1200, 2000, 2300] as const;
    expect(fit(byId('20-standard'), tall)).toBe('puerta-chica');
    expect(fit(byId('20-open-top'), tall)).toBe('techo');
    expect(fit(byId('20-flatrack'), [5600, 2400, 3000])).toBe('plataforma');
  });

  it('formatea milímetros con separador de miles', () => {
    expect(mm(12032)).toBe('12 032');
    expect(mm(590)).toBe('590');
  });
});
