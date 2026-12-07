import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NaviportApiService, resolveApiMediaUrl } from './naviport-api.service';

describe('URL de evidencia de inspección', () => {
  it('resuelve rutas de uploads contra el origen configurado para la API', () => {
    expect(
      resolveApiMediaUrl(
        '/uploads/scans/scan-123.jpg',
        'http://localhost:3000/api/v1',
        'http://localhost:4200/',
      ),
    ).toBe('http://localhost:3000/uploads/scans/scan-123.jpg');
  });

  it('rechaza rutas fuera de uploads y URLs de otro origen', () => {
    expect(
      resolveApiMediaUrl('/api/v1/auth/perfil', 'http://localhost:3000/api/v1', 'http://localhost/'),
    ).toBeNull();
    expect(
      resolveApiMediaUrl('https://example.com/uploads/scan.jpg', 'http://localhost:3000/api/v1', 'http://localhost/'),
    ).toBeNull();
  });
});

describe('NaviportApiService stored session', () => {
  let service: NaviportApiService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(NaviportApiService);
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.resetTestingModule();
  });

  it('reads token and user from localStorage when present', () => {
    service.setSession('local-tok', { id: 'u1', rol: 'operador', nombre: 'Ana', correo: 'ana@test.ec' });
    expect(service.getToken()).toBe('local-tok');
    expect(service.getStoredUser()).toEqual({ id: 'u1', rol: 'operador', nombre: 'Ana', correo: 'ana@test.ec' });
  });

  it('falls back to sessionStorage naviport.web-session when localStorage has no session', () => {
    sessionStorage.setItem(
      'naviport.web-session',
      JSON.stringify({
        accessToken: 'web-tok',
        usuario: { id: 'u2', rol: 'cliente', nombre: 'Importadora Sur', correo: 'imp@test.ec' },
      }),
    );

    expect(service.getToken()).toBe('web-tok');
    expect(service.getStoredUser()?.rol).toBe('cliente');
    expect(service.getStoredUser()?.nombre).toBe('Importadora Sur');
  });
});
