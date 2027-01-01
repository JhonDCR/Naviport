import { entrarAviso, salirAviso } from './animacion-avisos';

describe('animación de los avisos', () => {
  it('entra hasta el borde de arriba que indica Ionic y sale por el mismo lado', () => {
    const base = document.createElement('div');
    base.innerHTML = '<div class="toast-wrapper"></div>';
    const entra = entrarAviso(base, { top: '8px' });
    expect(base.querySelector<HTMLElement>('.toast-wrapper')!.style.transform).toBe('translateY(8px)');
    expect(entra.getDuration()).toBeGreaterThan(salirAviso(base, { top: '8px' }).getDuration());
  });
});
