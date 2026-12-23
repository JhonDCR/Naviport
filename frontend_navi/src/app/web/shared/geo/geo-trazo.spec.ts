import { TestBed } from '@angular/core/testing';
import { GeoEtiquetas } from './geo-etiquetas';
import { GeoLienzo } from './geo-lienzo';
import { proveerEstado } from './geo-pruebas';
import { GeoTrazo } from './geo-trazo';

const clave = 'naviport.geo.figuras';

function crear(): GeoTrazo {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [...proveerEstado(), GeoLienzo, GeoEtiquetas, GeoTrazo] });
  return TestBed.inject(GeoTrazo);
}

describe('GeoTrazo', () => {
  beforeEach(() => localStorage.removeItem(clave));
  afterEach(() => localStorage.removeItem(clave));

  it('fija una figura con el centro marcado y el radio escrito, y la conserva entre visitas', () => {
    const trazo = crear();
    trazo.elegir('circulo');
    trazo.clic([-80, 0]);
    trazo.fijar();
    expect(trazo.figuras(), 'sin radio no hay figura').toHaveLength(0);
    trazo.cambiarRadio(50);
    expect(trazo.vistaPrevia()).toContain('Área');
    trazo.fijar();
    expect(trazo.figuras()).toHaveLength(1);
    expect(trazo.figuras()[0].radioKm).toBe(50);
    expect(trazo.vertices()).toHaveLength(0);
    expect(crear().figuras()).toHaveLength(1);
  });

  it('avisa si el polígono no se puede cerrar y lo cierra cuando ya es válido', () => {
    const trazo = crear();
    trazo.elegir('poligono');
    trazo.clic([-80, 0]);
    trazo.clic([-78, 0]);
    trazo.cerrarPoligono();
    expect(trazo.error()).not.toBe('');
    expect(trazo.figuras()).toHaveLength(0);
    trazo.clic([-79, 2]);
    trazo.cerrarPoligono();
    expect(trazo.figuras()[0]).toMatchObject({ tipo: 'poligono' });
  });

  it('deshace la última figura y olvida la selección', () => {
    const trazo = crear();
    trazo.elegir('triangulo');
    trazo.clic([-80, 0]);
    trazo.cambiarRadio(20);
    trazo.fijar();
    expect(trazo.figuraActiva()).toBe(trazo.figuras()[0].id);
    trazo.deshacerFigura();
    expect(trazo.figuras()).toHaveLength(0);
    expect(trazo.figuraActiva()).toBeNull();
  });

  it('ignora un guardado dañado', () => {
    localStorage.setItem(clave, '{no es json');
    expect(crear().figuras()).toEqual([]);
  });
});
