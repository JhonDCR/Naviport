import { coordenadaValida, leerCoordenada, redondearCoordenada } from './coordenadas';

describe('coordenadas (WGS84, [lng, lat])', () => {
  it('lee un GeoJSON Point y una lista cruda, e ignora la altitud', () => {
    expect(leerCoordenada({ type: 'Point', coordinates: [-79.88, -2.25] })).toEqual([-79.88, -2.25]);
    expect(leerCoordenada([121.97, 30.62])).toEqual([121.97, 30.62]);
    expect(leerCoordenada({ coordinates: [10, 20, 99] })).toEqual([10, 20]);
  });

  it('descarta lo que está fuera de rango, no es finito o no tiene forma', () => {
    for (const malo of [
      null, undefined, 'x', {}, { coordinates: [1] }, { coordinates: ['1', '2'] },
      { coordinates: [181, 0] }, { coordinates: [0, 91] }, { coordinates: [NaN, 0] }, { coordinates: [0, Infinity] },

    ]) expect(leerCoordenada(malo)).toBeNull();
  });

  it('valida los límites inclusivos y redondea a 6 decimales', () => {
    expect(coordenadaValida(180, 90)).toBe(true);
    expect(coordenadaValida(-180, -90)).toBe(true);
    expect(redondearCoordenada(-79.8812345678)).toBe(-79.881235);
  });
});
