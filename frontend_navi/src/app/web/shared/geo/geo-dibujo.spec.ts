import {
  anclaEtiqueta, anilloRegular, cerrarAnillo, crearFigura, dentroDeZona, medirAnillo, normalizarAnillo, problemaPoligono, tramosMedicion,
} from './geo-dibujo';
import type { Coordenada } from './geo.models';

describe('geo-dibujo', () => {
  it('ancla la etiqueta bajo la figura, centrada en horizontal', () => {
    const circulo = anilloRegular('circulo', [-80, 0], 100);
    const [lng, lat] = anclaEtiqueta(circulo);
    expect(lng).toBeCloseTo(-80, 3);
    expect(lat).toBeCloseTo(Math.min(...circulo.map(([, y]) => y)), 6);
    expect(lat).toBeLessThan(0);
  });

  it('traza figuras regulares cerradas con el número de lados correcto', () => {
    const triangulo = anilloRegular('triangulo', [-80, 0], 100);
    const pentagono = anilloRegular('pentagono', [-80, 0], 100);
    expect(triangulo).toHaveLength(4);
    expect(pentagono).toHaveLength(6);
    expect(triangulo[0]).toEqual(triangulo[3]);
    // El triángulo queda «de pie»: su primer vértice es el más al norte.
    expect(triangulo[0][1]).toBeGreaterThan(triangulo[1][1]);
    expect(anilloRegular('circulo', [-80, 0], 100)).toHaveLength(65);
  });

  it('calcula área y perímetro con Turf (círculo de 100 km ≈ π·r²)', () => {
    const figura = crearFigura('circulo', anilloRegular('circulo', [-80, 0], 100), 1, 100);
    expect(figura.nombre).toBe('Círculo 1');
    expect(figura.areaKm2).toBeGreaterThan(31_000);
    expect(figura.areaKm2).toBeLessThan(31_500);
    expect(figura.perimetroKm).toBeGreaterThan(625);
    expect(figura.perimetroKm).toBeLessThan(630);
    expect(figura.centro[0]).toBeCloseTo(-80, 1);
  });

  it('valida el polígono libre: mínimo 3 vértices y sin lados cruzados', () => {
    expect(problemaPoligono([[0, 0], [1, 0]])).toContain('3 vértices');
    expect(problemaPoligono([[0, 0], [1, 0], [1, 1], [0, 1]])).toBe('');
    expect(problemaPoligono([[0, 0], [1, 1], [1, 0], [0, 1]])).toContain('se cruzan');
    expect(cerrarAnillo([[0, 0], [1, 0], [1, 1]])).toEqual([[0, 0], [1, 0], [1, 1], [0, 0]]);
  });

  it('detecta si una posición cae dentro de la zona, también con longitud desenvuelta', () => {
    const zona: Coordenada[] = [[-80, -3], [-79, -3], [-79.5, -2], [-80, -3]];
    expect(dentroDeZona(zona, [-79.5, -2.7])).toBe(true);
    expect(dentroDeZona(zona, [280.5, -2.7])).toBe(true);
    expect(dentroDeZona(zona, [-78, -2.7])).toBe(false);
  });

  it('normaliza la zona a [-180, 180] desplazándola entera', () => {
    expect(normalizarAnillo([[280, -3], [281, -3], [280.5, -2], [280, -3]])).toEqual([[-80, -3], [-79, -3], [-79.5, -2], [-80, -3]]);
    expect(normalizarAnillo([[179, 0], [181, 0], [180, 1], [179, 0]])).toBeNull();
  });

  it('mide tramos, acumulado y total', () => {
    const { parcialesKm, acumuladoKm, totalKm } = tramosMedicion([[0, 0], [1, 0], [1, 1]]);
    expect(parcialesKm).toHaveLength(2);
    expect(acumuladoKm[2]).toBeCloseTo(totalKm, 6);
    expect(totalKm).toBeGreaterThan(220);
    expect(medirAnillo(cerrarAnillo([[0, 0], [1, 0], [1, 1], [0, 1]])).areaKm2).toBeGreaterThan(12_000);
  });
});
