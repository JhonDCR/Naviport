import { detalleSolicitud, errorRuc, erroresConsulta, erroresSolicitud, type SolicitudCotizacion } from './formularios-cliente';

const valida: SolicitudCotizacion = {
  origen: 'Shanghai',
  destino: 'Guayaquil',
  cantidad: 2,
  categoria: 'alimentos',
  productos: 'Café tostado',
  peso: '18.5',
  indicaciones: '',
};

describe('formularios del Cliente', () => {
  it('acepta una solicitud completa', () => {
    expect(erroresSolicitud(valida)).toEqual({});
  });

  it('marca cada campo con su propio mensaje', () => {
    const errores = erroresSolicitud({ ...valida, origen: 'x', destino: '', cantidad: 0, productos: '', peso: null });
    expect(Object.keys(errores).sort()).toEqual(['cantidad', 'destino', 'origen', 'peso', 'productos']);
  });

  it('pide un destino distinto del origen y respeta los límites del backend', () => {
    expect(erroresSolicitud({ ...valida, destino: ' shanghai ' }).destino).toBe('El destino debe ser distinto del origen.');
    expect(erroresSolicitud({ ...valida, cantidad: 501 }).cantidad).toBeDefined();
    expect(erroresSolicitud({ ...valida, cantidad: 1.5 }).cantidad).toBeDefined();
    expect(erroresSolicitud({ ...valida, peso: 100_001 }).peso).toBe('El máximo es 100 000 t.');
  });

  it('resume la carga en el detalle que recibe Administración', () => {
    expect(detalleSolicitud({ ...valida, indicaciones: 'Mantener seco' })).toBe(
      'Mercancía: Alimentos y bebidas · Productos: Café tostado · Peso total estimado: 18.5 t · Manejo e indicaciones: Mantener seco',
    );
    expect(detalleSolicitud({ ...valida, productos: 'x'.repeat(700) }).length).toBe(600);
  });

  it('valida asunto y mensaje de soporte como el backend', () => {
    expect(erroresConsulta({ asunto: 'Aforo', mensaje: 'Necesito saber si hay aforo físico.' })).toEqual({});
    expect(Object.keys(erroresConsulta({ asunto: 'abc', mensaje: 'corto' })).sort()).toEqual(['asunto', 'mensaje']);
  });

  it('acepta un RUC vacío o de 13 dígitos', () => {
    expect(errorRuc('')).toBe('');
    expect(errorRuc(' 0992345678001 ')).toBe('');
    expect(errorRuc('099234567800')).not.toBe('');
    expect(errorRuc('0992-345678-001')).not.toBe('');
  });
});
