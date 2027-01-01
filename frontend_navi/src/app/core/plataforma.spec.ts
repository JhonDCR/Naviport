import { TestBed } from '@angular/core/testing';
import {
  cedeALaApp, decideMobileUi, isMobileUserAgent, isPublicWebUrl, MOBILE_VIEWPORT_QUERY, mobileHomeFor, mobileStartUrl, parseForcedView, PlataformaService, soloAppAt,
} from './plataforma';

describe('vista móvil', () => {
  it('lleva al inicio del rol móvil o, sin sesión móvil, a la introducción', () => {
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

  it('elige la app móvil en teléfonos aunque estén en horizontal o se manejen con ratón', () => {
    const base = { native: false, forced: null, userAgent: 'Mozilla/5.0 (Windows NT 10.0)', compactTouch: false };
    expect(decideMobileUi(base)).toBe(false);
    expect(decideMobileUi({ ...base, compactTouch: true })).toBe(true);
    expect(decideMobileUi({ ...base, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36' })).toBe(true);
    expect(decideMobileUi({ ...base, uaDataMobile: true })).toBe(true);
    expect(decideMobileUi({ ...base, native: true, forced: 'web' })).toBe(true);
  });

  it('respeta el forzado manual de vista', () => {
    const phone = { native: false, forced: 'web' as const, userAgent: 'iPhone', compactTouch: true };
    expect(decideMobileUi(phone)).toBe(false);
    expect(decideMobileUi({ ...phone, forced: 'movil', userAgent: 'Windows', compactTouch: false })).toBe(true);
    expect(parseForcedView('movil')).toBe('movil');
    expect(parseForcedView('otra')).toBeNull();
  });

  it('la web solo cede el sitio a la app con ?vista=movil, no por ser un teléfono', () => {
    sessionStorage.clear();
    expect(soloAppAt('/servicios')).toBe(false);
    expect(soloAppAt('/servicios?vista=movil')).toBe(true);
    expect(soloAppAt('/servicios?vista=auto')).toBe(false);
  });

  it('en un teléfono o tablet las páginas públicas pasan a la app, salvo los textos legales o con una cuenta web abierta', () => {
    sessionStorage.clear();
    const original = window.matchMedia;
    window.matchMedia = vi.fn(() => ({ matches: true })) as unknown as typeof window.matchMedia;
    expect(cedeALaApp('/', false)).toBe(true);
    expect(cedeALaApp('/servicios?acceso=login', false)).toBe(true);
    expect(cedeALaApp('/servicios', true)).toBe(false);
    expect(cedeALaApp('/privacidad', false)).toBe(false);
    expect(cedeALaApp('/gerente/inicio', false)).toBe(false);
    expect(cedeALaApp('/servicios?vista=web', false)).toBe(false);
    sessionStorage.clear();
    window.matchMedia = original;
    expect(cedeALaApp('/servicios', false)).toBe(false);
  });

  it('distingue agentes móviles de tablets y escritorio', () => {
    expect(isMobileUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(true);
    expect(isMobileUserAgent('Mozilla/5.0 (Linux; Android 14; SM-X710) Safari/537.36')).toBe(false);
    expect(isMobileUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)')).toBe(false);
  });

  it('solo Cliente y Operador tienen inicio móvil', () => {
    expect(mobileHomeFor('cliente')).toBe('/cliente/inicio');
    expect(mobileHomeFor('admin')).toBeNull();
  });
});

describe('PlataformaService', () => {
  const original = window.matchMedia;
  let matches = false;
  let listener: (() => void) | null = null;

  beforeEach(() => {
    matches = false;
    listener = null;
    sessionStorage.clear();
    window.matchMedia = vi.fn(() => ({
      get matches() { return matches; },
      addEventListener: (_: string, fn: () => void) => { listener = fn; },
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = original;
  });

  it('por encima del ancho de una tablet no toma por móvil una laptop táctil con ratón', () => {
    const [ancho, ...tactiles] = MOBILE_VIEWPORT_QUERY.split(',');
    expect(ancho).toBe('(max-width: 820px)');
    expect(tactiles.every(part => part.includes('(hover: none)'))).toBe(true);
  });

  it('cambia la señal solo cuando cambia la pantalla', () => {
    const plataforma = TestBed.inject(PlataformaService);
    expect(plataforma.modoMovil()).toBe(false);
    matches = true;
    listener?.();
    expect(plataforma.modoMovil()).toBe(true);
  });
});
