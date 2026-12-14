import { isPublicWebUrl, mobileStartUrl } from './vista-movil';

describe('vista móvil', () => {
  it('lleva al inicio del rol móvil o a la introducción', () => {
    expect(mobileStartUrl('t', 'cliente')).toBe('/cliente/inicio');
    expect(mobileStartUrl('t', 'operador')).toBe('/operador/inicio');
    expect(mobileStartUrl('t', 'gerente')).toBe('/introduccion');
    expect(mobileStartUrl(null, 'cliente')).toBe('/introduccion');
  });

  it('reconoce las páginas públicas de la web', () => {
    expect(isPublicWebUrl('/servicios?acceso=login')).toBe(true);
    expect(isPublicWebUrl('/portal-cliente/pedidos')).toBe(true);
    expect(isPublicWebUrl('/gerente/dashboard')).toBe(false);
    expect(isPublicWebUrl('/serviciosx')).toBe(false);
  });
});
