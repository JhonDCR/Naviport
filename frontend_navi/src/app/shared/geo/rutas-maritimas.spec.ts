import { along } from '@turf/along';
import { length } from '@turf/length';
import { lineSliceAlong } from '@turf/line-slice-along';
import { lineString } from '@turf/helpers';
import { desenvolver, largoKm, posicionEn, rutasReferencia, tramoEntre, tramos, type Coordenada } from './rutas-maritimas';

const km = { units: 'kilometers' as const };
const rutaLarga = desenvolver(rutasReferencia['shanghai-guayaquil'].puntos);
const rutaCorta = desenvolver(rutasReferencia['miami-guayaquil'].puntos);

/** Referencia: la implementación anterior, que recorría y medía toda la línea en cada llamada. */
const referencia = {
  largo: (ruta: Coordenada[]) => length(lineString(ruta), km),
  posicion: (ruta: Coordenada[], recorrido: number) => {
    const linea = lineString(ruta);
    return along(linea, Math.min(Math.max(recorrido, 0), length(linea, km)), km).geometry.coordinates as Coordenada;
  },
  tramos: (ruta: Coordenada[], recorrido: number) => {
    const linea = lineString(ruta);
    const total = length(linea, km);
    const actual = Math.min(Math.max(recorrido, 0), total);
    const corte = (d: number, h: number) => h - d < 0.01 ? [] : lineSliceAlong(linea, d, h, km).geometry.coordinates as Coordenada[];
    return { recorrido: corte(0, actual), proyectado: corte(actual, total) };
  },
};

describe('rutas-maritimas indexadas', () => {
  for (const [nombre, ruta] of [['transpacífica', rutaLarga], ['caribe', rutaCorta]] as const) {
    describe(nombre, () => {
      it('mide lo mismo que turf', () => {
        expect(largoKm(ruta)).toBeCloseTo(referencia.largo(ruta), 6);
      });

      it('ubica el buque donde lo hacía la implementación anterior (< 1 m)', () => {
        const total = largoKm(ruta);
        for (const fraccion of [0, 0.001, 0.13, 0.5, 0.77, 0.999, 1]) {
          const [lng, lat] = posicionEn(ruta, total * fraccion).coord;
          const [rlng, rlat] = referencia.posicion(ruta, total * fraccion);
          expect(Math.abs(lng - rlng)).toBeLessThan(1e-5);
          expect(Math.abs(lat - rlat)).toBeLessThan(1e-5);
        }
      });

      it('parte la ruta en estela y tramo pendiente que se empalman en el buque', () => {
        const total = largoKm(ruta);
        for (const fraccion of [0.2, 0.5, 0.93]) {
          const { recorrido, proyectado } = tramos(ruta, total * fraccion);
          const esperado = referencia.tramos(ruta, total * fraccion);
          expect(recorrido.length).toBe(esperado.recorrido.length);
          expect(proyectado.length).toBe(esperado.proyectado.length);
          expect(recorrido.at(-1)).toEqual(proyectado[0]);
          expect(recorrido[0]).toEqual(ruta[0]);
          expect(proyectado.at(-1)).toEqual(ruta.at(-1));
        }
      });
    });
  }

  it('devuelve estela vacía al inicio y tramo pendiente vacío al llegar', () => {
    expect(tramos(rutaCorta, 0).recorrido).toEqual([]);
    expect(tramos(rutaCorta, largoKm(rutaCorta)).proyectado).toEqual([]);
  });

  it('el rumbo apunta al tramo navegado y queda en 0–360', () => {
    const { rumbo } = posicionEn(rutaLarga, largoKm(rutaLarga) * 0.4);
    expect(rumbo).toBeGreaterThanOrEqual(0);
    expect(rumbo).toBeLessThan(360);
  });

  it('tramoEntre recorta el tramo exacto entre dos distancias (la parte simulada de la estela)', () => {
    const total = largoKm(rutaLarga);
    const desde = total * 0.3;
    const hasta = total * 0.45;
    const tramo = tramoEntre(rutaLarga, desde, hasta);
    expect(tramo.length).toBeGreaterThanOrEqual(2);
    expect(tramo[0]).toEqual(posicionEn(rutaLarga, desde).coord);
    expect(tramo.at(-1)).toEqual(posicionEn(rutaLarga, hasta).coord);
    expect(largoKm(tramo)).toBeCloseTo(hasta - desde, 3);
  });

  it('tramoEntre devuelve vacío si el tramo es nulo o está invertido', () => {
    expect(tramoEntre(rutaCorta, 100, 100)).toEqual([]);
    expect(tramoEntre(rutaCorta, 300, 100)).toEqual([]);
    expect(tramoEntre(rutaCorta, 0, 0.001)).toEqual([]);
  });

  it('no se rompe con una ruta de un solo punto', () => {
    expect(largoKm([[0, 0]])).toBe(0);
    expect(tramos([[0, 0]], 5)).toEqual({ recorrido: [], proyectado: [] });
  });

  it('rendimiento: la ruta indexada gana a recorrerla y medirla en cada paso (50 buques × 200 pasos)', () => {
    const total = largoKm(rutaLarga);
    const pasos = 200;
    const buques = 50;
    const t0 = performance.now();
    for (let paso = 0; paso < pasos; paso++) for (let b = 0; b < buques; b++) {
      const d = total * ((paso + b) % pasos) / pasos;
      posicionEn(rutaLarga, d);
      tramos(rutaLarga, d);
    }
    const nuevo = performance.now() - t0;
    const t1 = performance.now();
    for (let paso = 0; paso < pasos; paso++) for (let b = 0; b < buques; b++) {
      const d = total * ((paso + b) % pasos) / pasos;
      referencia.posicion(rutaLarga, d);
      referencia.tramos(rutaLarga, d);
    }
    const anterior = performance.now() - t1;
    console.info(`[geo-rendimiento] indexada ${nuevo.toFixed(1)} ms · anterior ${anterior.toFixed(1)} ms · ×${(anterior / nuevo).toFixed(1)}`);
    expect(nuevo).toBeLessThan(anterior);
  });
});
