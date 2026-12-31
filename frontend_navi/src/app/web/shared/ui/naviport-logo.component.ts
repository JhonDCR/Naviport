import { Component, computed, inject, input } from '@angular/core';
import { WebTheme } from './web-theme';

/** Proporción (ancho / alto) de cada variante recortada en assets/brand. */
const ratio = { horizontal: 1242.3 / 459, isotipo: 816.5 / 913.7 } as const;

/**
 * Logo de NaviPort con la versión que corresponde a la superficie: azul sobre fondos claros y blanca sobre oscuros.
 * Con `surface="auto"` sigue el tema claro/oscuro de la web; con `light` o `dark` queda fija (por ejemplo, en la barra
 * lateral, que siempre es oscura). El alto se ajusta con `--logo-height` y el ancho sale de la proporción del archivo.
 */
@Component({
  selector: 'app-naviport-logo',
  template: `<img [src]="src()" [alt]="label()" [attr.width]="width()" [attr.height]="height" decoding="async" draggable="false">`,
  styles: `
    :host { display: inline-flex; flex: none; }
    img { display: block; width: auto; height: var(--logo-height, 36px); }
  `,
})
export class NaviportLogoComponent {
  private readonly theme = inject(WebTheme);
  readonly variant = input<'horizontal' | 'isotipo'>('horizontal');
  readonly surface = input<'auto' | 'light' | 'dark'>('auto');
  /** Texto alternativo; vacío cuando el enlace que lo contiene ya lleva su propio nombre. */
  readonly label = input('');

  protected readonly height = 100;
  protected readonly width = computed(() => Math.round(this.height * ratio[this.variant()]));
  protected readonly src = computed(() => {
    const dark = this.surface() === 'dark' || (this.surface() === 'auto' && this.theme.dark());
    return `assets/brand/naviport-${this.variant()}-${dark ? 'blanco' : 'azul'}.svg`;
  });
}
