import { createAnimation, type Animation } from '@ionic/angular';

interface Opciones {
  top?: string;
}

const quieto = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const enSuSitio = (top = '0px') => `translateY(${top})`;
/** Del todo por encima del borde de la pantalla, contando su propia altura. */
const FUERA = 'translateY(calc(-100% - 12px))';

function partes(base: HTMLElement): { caja: HTMLElement; animacion: Animation } {
  const caja = (base.shadowRoot ?? base).querySelector<HTMLElement>('.toast-wrapper')!;
  return { caja, animacion: createAnimation().addElement(caja) };
}

/** Los avisos bajan desde el borde de arriba y se frenan con suavidad; con movimiento reducido solo aparecen. */
export function entrarAviso(base: HTMLElement, { top }: Opciones): Animation {
  const { caja, animacion } = partes(base);
  const fin = enSuSitio(top);
  caja.style.transform = fin;
  animacion.duration(quieto() ? 120 : 380).easing('cubic-bezier(0.22, 1, 0.36, 1)').fromTo('opacity', 0.01, 1);
  return quieto() ? animacion : animacion.fromTo('transform', FUERA, fin);
}

export function salirAviso(base: HTMLElement, { top }: Opciones): Animation {
  const { animacion } = partes(base);
  animacion.duration(quieto() ? 100 : 220).easing('cubic-bezier(0.4, 0, 1, 1)').fromTo('opacity', 1, 0);
  return quieto() ? animacion : animacion.fromTo('transform', enSuSitio(top), FUERA);
}
