import { afterEach, describe, expect, it, vi } from 'vitest';
import { webRequest } from './web-api';

describe('webRequest', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('sin conexión falla con un mensaje en español y sigue siendo un error de red', async () => {
    const cause = new TypeError('Failed to fetch');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause));
    const error: unknown = await webRequest('viajes').catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(TypeError);
    expect((error as Error).message).toContain('No pudimos conectar con NaviPort');
    expect((error as Error).cause).toBe(cause);
  });

  it('si la cancela quien la pidió, deja pasar la cancelación', async () => {
    const controller = new AbortController();
    controller.abort();
    const cause = new DOMException('Cancelada', 'AbortError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cause));
    await expect(webRequest('viajes', { signal: controller.signal })).rejects.toBe(cause);
  });
});
