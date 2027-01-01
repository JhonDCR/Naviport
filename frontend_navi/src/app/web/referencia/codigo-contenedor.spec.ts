import { digitoDeControl, revisarCodigo } from './codigo-contenedor';

describe('código de contenedor (ISO 6346)', () => {
  it('calcula el dígito de control de códigos conocidos', () => {
    expect(digitoDeControl('CSQU305438')).toBe(3);
    expect(digitoDeControl('NVPU482193')).toBe(0);
  });

  it('acepta espacios, guiones y minúsculas, y detecta un número cambiado', () => {
    expect(revisarCodigo('csqu 305438-3')).toEqual({ estado: 'correcto', codigo: 'CSQU 305438-3' });
    expect(revisarCodigo('CSQU3054373')).toMatchObject({ estado: 'digito' });
  });

  it('distingue lo incompleto de lo mal escrito', () => {
    expect(revisarCodigo('')).toEqual({ estado: 'vacio' });
    expect(revisarCodigo('CSQU30')).toEqual({ estado: 'incompleto', faltan: 5 });
    expect(revisarCodigo('1234')).toEqual({ estado: 'formato' });
  });
});
