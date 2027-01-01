import { Component, input } from '@angular/core';

export type Pais = 'ecuador' | 'eeuu' | 'china';

const FRANJAS = Array.from({ length: 7 }, (_, i) => `M0 ${((i * 80) / 13).toFixed(2)}h60v${(40 / 13).toFixed(2)}H0z`).join('');
const ESTRELLAS_EEUU = Array.from({ length: 20 }, (_, i) => ({ x: 3 + (i % 5) * 4.5, y: 3 + Math.floor(i / 5) * 5.2 }));

/** Bandera simplificada de 60 × 40 para usar dentro de un SVG: `<g app-bandera pais="china" />`. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'g[app-bandera]',
  template: `
    @switch (pais()) {
      @case ('ecuador') {
        <svg:path fill="#ffdd00" d="M0 0h60v20H0z" /><svg:path fill="#034ea2" d="M0 20h60v10H0z" /><svg:path fill="#ed1c24" d="M0 30h60v10H0z" />
        <!-- Escudo resumido: cóndor, óvalo con el cielo, el Chimborazo y el río; sin él sería la bandera de Colombia. -->
        <svg:path fill="#3a2a1c" d="M30 11.500q-5-4-12.500-2.500q2 1.500 3 3.500q2.500 0 4 2q3.500 1 5.500 1t5.500-1q1.500-2 4-2q1-2 3-3.500q-7.500-1.500-12.500 2.500z" />
        <svg:ellipse cx="30" cy="22" rx="5.800" ry="7.600" fill="#8fd0f0" stroke="#b8860b" stroke-width="1.300" />
        <svg:path fill="#fff" d="M25 23l4.500-5.500 5.300 5.500z" /><svg:path fill="#3d8b40" d="M24.300 22.700h11.400q-.3 2-1.400 3.800h-8.600q-1.100-1.800-1.400-3.800z" />
        <svg:path fill="#2a6fb5" d="M25.700 26.500h8.600q-1.700 2.600-4.300 2.800q-2.600-.2-4.300-2.800z" /><svg:circle cx="30" cy="16.700" r="1.200" fill="#ffd400" />
      }
      @case ('eeuu') {
        <svg:path fill="#fff" d="M0 0h60v40H0z" /><svg:path fill="#b22234" [attr.d]="franjas" /><svg:path fill="#3c3b6e" d="M0 0h24v21.54H0z" />
        @for (e of estrellas; track $index) { <svg:circle fill="#fff" [attr.cx]="e.x" [attr.cy]="e.y" r=".95" /> }
      }
      @case ('china') {
        <svg:path fill="#ee1c25" d="M0 0h60v40H0z" /><svg:path fill="#ffde00" d="M10.00 4.00L11.35 8.15L15.71 8.15L12.18 10.71L13.53 14.85L10.00 12.29L6.47 14.85L7.82 10.71L4.29 8.15L8.65 8.15ZM21.00 2.27L20.70 3.69L21.96 4.42L20.51 4.57L20.21 5.99L19.62 4.66L18.17 4.81L19.25 3.84L18.66 2.51L19.92 3.24ZM24.35 6.03L24.55 7.47L25.98 7.72L24.67 8.36L24.88 9.80L23.87 8.75L22.56 9.39L23.24 8.11L22.23 7.06L23.67 7.31ZM24.00 12.00L24.45 13.38L25.90 13.38L24.73 14.24L25.18 15.62L24.00 14.76L22.82 15.62L23.27 14.24L22.10 13.38L23.55 13.38ZM21.00 16.27L20.70 17.69L21.96 18.42L20.51 18.57L20.21 19.99L19.62 18.66L18.17 18.81L19.25 17.84L18.66 16.51L19.92 17.24Z" />
      }
    }
  `,
})
export class BanderaComponent {
  readonly pais = input.required<Pais>();
  protected readonly franjas = FRANJAS;
  protected readonly estrellas = ESTRELLAS_EEUU;
}
