import { describe, expect, it, vi } from 'vitest';
import { RefrescoDePagina, esRefrescable } from './refresco-de-pagina';

describe('RefrescoDePagina', () => {
  it('solo se activa en pantallas que saben recargarse', () => {
    const refresco = new RefrescoDePagina();
    refresco.activar({});
    expect(refresco.disponible()).toBe(false);
    refresco.activar({ refrescar: async () => undefined });
    expect(refresco.disponible()).toBe(true);
    expect(esRefrescable(null)).toBe(false);
  });

  it('recarga la pantalla y cierra el indicador aunque la carga falle', async () => {
    const refresco = new RefrescoDePagina();
    const complete = vi.fn().mockResolvedValue(undefined);
    refresco.activar({ refrescar: vi.fn().mockRejectedValue(new Error('sin red')) });
    await expect(refresco.refrescar({ target: { complete } } as unknown as Event)).rejects.toThrow('sin red');
    expect(complete).toHaveBeenCalled();
  });
});
