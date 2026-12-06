import { describe, expect, it } from 'vitest';
import { resolveApiMediaUrl } from './naviport-api.service';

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
