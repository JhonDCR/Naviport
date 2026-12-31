import { afterEach, describe, expect, it, vi } from 'vitest';
import { erroresRecientes, NaviportErrorHandler, registrarError } from './registro-errores';

describe('registro de errores', () => {
  afterEach(() => vi.restoreAllMocks());

  it('guarda origen, mensaje, pantalla y contexto, y escribe en la consola', () => {
    const consola = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const registro = registrarError('api', new TypeError('Failed to fetch'), { metodo: 'GET', ruta: '/cargas' });
    expect(registro).toMatchObject({ origen: 'api', mensaje: 'TypeError: Failed to fetch', contexto: { metodo: 'GET', ruta: '/cargas' } });
    expect(erroresRecientes().at(-1)).toEqual(registro);
    expect(consola).toHaveBeenCalledOnce();
  });

  it('conserva solo los últimos errores', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (let i = 0; i < 40; i++) registrarError('prueba', `error ${i}`);
    expect(erroresRecientes()).toHaveLength(30);
    expect(erroresRecientes().at(-1)?.mensaje).toBe('error 39');
  });

  it('el ErrorHandler global usa el registro central', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    new NaviportErrorHandler().handleError(new Error('plantilla'));
    expect(erroresRecientes().at(-1)).toMatchObject({ origen: 'sin-capturar', mensaje: 'Error: plantilla' });
  });
});
