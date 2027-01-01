import { TestBed } from '@angular/core/testing';
import { CLAVE_NAVEGACION, ESTILOS_NAVEGACION, NavegacionService } from './navegacion';

describe('estilo de navegación', () => {
  beforeEach(() => localStorage.removeItem(CLAVE_NAVEGACION));
  afterEach(() => localStorage.removeItem(CLAVE_NAVEGACION));

  it('empieza con la barra de siempre y guarda la elección en el dispositivo', () => {
    const servicio = TestBed.inject(NavegacionService);
    expect(servicio.estilo()).toBe('indicador');
    servicio.elegir('drawer');
    expect(localStorage.getItem(CLAVE_NAVEGACION)).toBe('drawer');
    expect(document.documentElement.dataset['navegacion']).toBe('drawer');
  });

  it('recupera lo guardado al volver a abrir', () => {
    localStorage.setItem(CLAVE_NAVEGACION, 'pill');
    expect(TestBed.inject(NavegacionService).estilo()).toBe('pill');
  });

  it('ignora un valor guardado que ya no existe', () => {
    localStorage.setItem(CLAVE_NAVEGACION, 'burbujas');
    expect(TestBed.inject(NavegacionService).estilo()).toBe('indicador');
  });

  it('ofrece los cinco estilos', () => {
    expect(ESTILOS_NAVEGACION.map(({ id }) => id).sort()).toEqual(['dock', 'drawer', 'indicador', 'minimal', 'pill']);
  });
});
