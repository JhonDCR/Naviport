import { etiquetaEstadoViaje } from './estados-viaje';

describe('etiquetaEstadoViaje', () => {
  it('usa el mismo nombre en todos los roles', () => {
    expect(etiquetaEstadoViaje('retrasado')).toBe('Con retraso');
    expect(etiquetaEstadoViaje('en_ruta')).toBe('En ruta');
  });

  it('nunca muestra el valor crudo de la API', () => {
    expect(etiquetaEstadoViaje('en_aduana')).toBe('En aduana');
    expect(etiquetaEstadoViaje(undefined)).toBe('Sin estado');
  });
});
