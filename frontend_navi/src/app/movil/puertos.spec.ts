import { puerto, puertoEscrito } from './puertos';

describe('códigos de puerto', () => {
  it('reconoce el nombre con o sin tilde', () => {
    expect(puerto('Shanghai')).toEqual({ codigo: 'SHA', nombre: 'Shanghái' });
    expect(puerto('Puerto Limón').codigo).toBe('LIO');
  });

  it('Manzanillo solo tiene código si el dato confirma México', () => {
    expect(puerto('Manzanillo', 'MÉX').codigo).toBe('ZLO');
    expect(puerto('Manzanillo', 'PAN').codigo).toBeNull();
    expect(puerto('Manzanillo').codigo).toBeNull();
  });

  it('lee el país de un puerto escrito a mano', () => {
    expect(puertoEscrito('Shanghai').nombre).toBe('Shanghái');
    expect(puertoEscrito('Manzanillo, México').codigo).toBe('ZLO');
    expect(puertoEscrito('Manzanillo (Terminal - México)').codigo).toBe('ZLO');
    expect(puertoEscrito('Manzanillo, Panamá')).toEqual({ codigo: null, nombre: 'Manzanillo, Panamá' });
    expect(puertoEscrito('Manzanillo').codigo).toBeNull();
  });

  it('un puerto desconocido conserva su nombre', () => {
    expect(puerto('Valparaíso')).toEqual({ codigo: null, nombre: 'Valparaíso' });
  });
});
