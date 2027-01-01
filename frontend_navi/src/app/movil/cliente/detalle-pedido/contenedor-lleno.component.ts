import { Component, computed, input } from '@angular/core';

/** Carga máxima habitual de un contenedor de 40 pies, en toneladas. */
const MAXIMO_T = 26;
const COSTILLAS = 22;

const TIPOS = {
  seco: { color: '#f0641e', borde: '#b8420c', frase: 'Contenedor seco' },
  refrigerado: { color: '#1aa6d9', borde: '#0c6f95', frase: 'Contenedor refrigerado' },
  especial: { color: '#1f9d5b', borde: '#0f6b3b', frase: 'Contenedor especial' },
};

/** El contenedor del cliente dibujado: las planchas pintadas muestran cuánto de su peso máximo va usado. */
@Component({
  selector: 'app-contenedor-lleno',
  template: `
    <svg viewBox="0 0 320 96" role="img" [attr.aria-label]="leido()">
      <rect x="2" y="6" width="316" height="78" rx="4" [attr.fill]="tipo().borde" />
      @for (x of planchas; track x; let i = $index) {
        <rect [attr.x]="10 + x" y="13" width="11" height="64" rx="1.5" [attr.fill]="i < pintadas() ? tipo().color : '#ffffff'" [attr.fill-opacity]="i < pintadas() ? 1 : 0.22" />
      }
      @for (x of [2, 306]; track x) { @for (y of [6, 76]; track y) { <rect [attr.x]="x" [attr.y]="y" width="12" height="8" rx="1.5" fill="#0b1b2e" /> } }
      <rect x="20" y="84" width="26" height="8" fill="#0b1b2e" /><rect x="274" y="84" width="26" height="8" fill="#0b1b2e" />
    </svg>
    <p><b>{{ tipo().frase }}, {{ toneladas() }} t</b><span>{{ uso() }}</span></p>
  `,
  styles: `
    :host { display: grid; gap: 10px; }
    svg { display: block; width: 100%; height: auto; }
    p { display: grid; margin: 0; line-height: 1.45; }
    b { font-size: 15.5px; font-weight: 600; }
    span { color: var(--m-ink-2); font-size: 14px; }
  `,
})
export class ContenedorLlenoComponent {
  readonly peso = input.required<number>();
  readonly clase = input('');

  protected readonly planchas = Array.from({ length: COSTILLAS }, (_, i) => i * 13.7);
  protected readonly tipo = computed(() => {
    const clase = this.clase().toLowerCase();
    return clase.includes('refri') ? TIPOS.refrigerado : clase.includes('especial') ? TIPOS.especial : TIPOS.seco;
  });
  private readonly parte = computed(() => Math.min(1, this.peso() / MAXIMO_T));
  protected readonly pintadas = computed(() => Math.max(1, Math.round(this.parte() * COSTILLAS)));
  protected readonly toneladas = computed(() => this.peso().toLocaleString('en-US', { maximumFractionDigits: 1 }));
  protected readonly uso = computed(() => {
    const libres = MAXIMO_T - this.peso();
    return libres < 1 ? 'Va al límite de peso de uno de 40 pies' : `Le cabrían unas ${Math.floor(libres)} t más si es de 40 pies`;
  });
  protected readonly leido = computed(() => `${this.tipo().frase} al ${Math.round(this.parte() * 100)} % de su peso máximo`);
}
