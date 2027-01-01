import { equipment, espacioPara, fit, mm } from './equipos';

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

describe('equipos: espacio para un pedido', () => {
  it('calcula volumen, peso y cuántos equipos hacen falta', () => {
    const { metros, kilos, opciones } = espacioPara({ largo: 120, ancho: 80, alto: 100, piezas: 40, kilos: 250 });
    expect(metros).toBeCloseTo(38.4);
    expect(kilos).toBe(10_000);
    expect(opciones.map(({ item, unidades }) => [item.id, unidades])).toEqual([['20-standard', 2], ['40-standard', 1], ['40-standard-high-cube', 1]]);
  });

  it('manda el peso cuando la carga es pesada y descarta los equipos por cuya puerta no pasa', () => {
    expect(espacioPara({ largo: 100, ancho: 100, alto: 50, piezas: 30, kilos: 2000 }).opciones[0].unidades).toBe(3);
    expect(espacioPara({ largo: 120, ancho: 100, alto: 250, piezas: 1, kilos: 100 }).opciones.map(({ item }) => item.id)).toEqual(['40-standard-high-cube']);
  });
});
