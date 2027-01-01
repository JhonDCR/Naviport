import { validateSync } from 'class-validator';
import {
  esAnilloCerrado,
  esLngLat,
  IsLngLat,
  validadorPoligono,
} from './wgs84';

class ConCoordenadas {
  @IsLngLat()
  coordenadas: unknown;
}

const errores = (coordenadas: unknown) =>
  validateSync(Object.assign(new ConCoordenadas(), { coordenadas })).length;

describe('wgs84', () => {
  it('acepta pares [lng, lat] en rango, bordes incluidos', () => {
    expect(esLngLat([-79.9, -2.28])).toBe(true);
    expect(esLngLat([180, 90])).toBe(true);
    expect(esLngLat([-180, -90])).toBe(true);
  });

  it('rechaza latitud fuera de rango (típico de [lat, lng] invertido), NaN, Infinity y formas incorrectas', () => {
    expect(esLngLat([-2.28, -100])).toBe(false);
    expect(esLngLat([181, 0])).toBe(false);
    expect(esLngLat([Number.NaN, 0])).toBe(false);
    expect(esLngLat([Number.POSITIVE_INFINITY, 0])).toBe(false);
    expect(esLngLat([1, 2, 3])).toBe(false);
    expect(esLngLat(['1', 2])).toBe(false);
    expect(esLngLat(null)).toBe(false);
  });

  it('valida anillos: cerrados, 4–201 pares y al menos 3 vértices distintos', () => {
    const triangulo = [
      [-80, -3],
      [-79, -3],
      [-79.5, -2],
      [-80, -3],
    ];
    expect(esAnilloCerrado(triangulo)).toBe(true);
    expect(esAnilloCerrado(triangulo.slice(0, 3))).toBe(false);
    expect(
      esAnilloCerrado([
        [-80, -3],
        [-79, -3],
        [-79.5, -2],
        [-80, -2.9],
      ]),
    ).toBe(false);
    expect(
      esAnilloCerrado([
        [0, 0],
        [0, 0],
        [1, 1],
        [0, 0],
      ]),
    ).toBe(false);
    expect(
      esAnilloCerrado([
        [-80, -3],
        [-79, 95],
        [-79.5, -2],
        [-80, -3],
      ]),
    ).toBe(false);
    const enorme = Array.from({ length: 202 }, (_, i) => [i % 2, i % 3]);
    expect(esAnilloCerrado(enorme)).toBe(false);
  });

  it('el validador Mongoose de polígono exige un único anillo exterior válido', () => {
    const anillo = [
      [-80, -3],
      [-79, -3],
      [-79.5, -2],
      [-80, -3],
    ];
    expect(validadorPoligono.validator([anillo])).toBe(true);
    expect(validadorPoligono.validator([anillo, anillo])).toBe(false);
    expect(validadorPoligono.validator(anillo)).toBe(false);
  });

  it('@IsLngLat marca error en el DTO cuando el par no es WGS84', () => {
    expect(errores([122.065, 30.626])).toBe(0);
    expect(errores([30.626, 222])).toBe(1);
    expect(errores('122,30')).toBe(1);
  });
});
