import { TestBed } from '@angular/core/testing';
import { PaginasComponent, singular } from './paginas.component';

describe('PaginasComponent', () => {
  const etiqueta = (total: number, page = 1, unit = 'mantenimientos') => {
    const fixture = TestBed.createComponent(PaginasComponent);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('size', 12);
    fixture.componentRef.setInput('unit', unit);
    return fixture.componentInstance.label();
  };

  it('concuerda en número con el total', () => {
    expect(etiqueta(1)).toBe('1 mantenimiento');
    expect(etiqueta(1, 1, 'inspecciones')).toBe('1 inspección');
    expect(etiqueta(7)).toBe('7 mantenimientos');
    expect(etiqueta(30, 2)).toBe('13–24 de 30 mantenimientos');
  });

  it('pasa a singular las unidades de las listas', () => {
    expect(['cargas', 'envíos', 'incidentes', 'registros', 'turnos', 'inspecciones'].map(singular))
      .toEqual(['carga', 'envío', 'incidente', 'registro', 'turno', 'inspección']);
  });
});
