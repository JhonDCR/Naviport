import { Component, input, output } from '@angular/core';

export const ZONAS = ['Puertas', 'Costado', 'Techo', 'Base'] as const;
export type Zona = (typeof ZONAS)[number];

/** Frase que se guarda con la inspección; vacía si no se marcó ninguna zona. */
export function fraseDeZonas(zonas: readonly Zona[]): string {
  const nombres = ZONAS.filter((z) => zonas.includes(z)).map((z) => z.toLowerCase());
  if (!nombres.length) return '';
  return `Daño en: ${nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]}.`;
}

/** Un contenedor dibujado: se toca la parte dañada y se pinta de rojo. */
@Component({
  selector: 'app-zonas-danio',
  template: `
    <p id="donde">Toca dónde está el daño</p>
    <svg viewBox="0 0 320 170" aria-hidden="true">
      <g (click)="tocar.emit('Techo')" [class.mal]="marcada('Techo')"><path class="a" d="M14 52 84 12H308L238 52Z" /><path class="l" d="M54 52 124 12M94 52 164 12M134 52 204 12M174 52 244 12M206 52 276 12" /></g>
      <g (click)="tocar.emit('Costado')" [class.mal]="marcada('Costado')"><path class="b" d="M14 52H238V142H14Z" /><path class="l" d="M32 60V134M50 60V134M68 60V134M86 60V134M104 60V134M122 60V134M140 60V134M158 60V134M176 60V134M194 60V134M212 60V134M226 60V134" /></g>
      <g (click)="tocar.emit('Puertas')" [class.mal]="marcada('Puertas')"><path class="c" d="M238 52 308 12V102L238 142Z" /><path class="l" d="M273 32V122M258 47V125M289 29V107" /></g>
      <g (click)="tocar.emit('Base')" [class.mal]="marcada('Base')"><path class="d" d="M14 142H238L308 102V116L238 158H14Z" /></g>
    </svg>
    <div role="group" aria-labelledby="donde">
      @for (zona of zonas; track zona) { <button type="button" [attr.aria-pressed]="marcada(zona)" (click)="tocar.emit(zona)">{{ zona }}</button> }
    </div>
  `,
  styles: `
    :host { display: block; margin-top: 16px; }
    p { margin: 0 0 10px; font-size: 16px; font-weight: 600; }
    svg { display: block; width: 100%; max-width: 340px; margin: 0 auto; }
    g { cursor: pointer; }
    .a { fill: #37c0ee; } .b { fill: #1aa6d9; } .c { fill: #0f86b3; } .d { fill: #5b6b80; }
    .l { fill: none; stroke: #0b6387; stroke-width: 2.5; }
    .mal path { fill: #d3202f; } .mal .l { fill: none; stroke: #8d0f1b; }
    div { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; margin-top: 12px; }
    button { min-height: 44px; padding: 0 2px; border: 1.5px solid var(--np-linea); border-radius: 12px; background: none; color: var(--np-texto); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
    [aria-pressed='true'] { border-color: #d3202f; background: #d3202f; color: #fff; }
  `,
})
export class ZonasDanioComponent {
  readonly marcadas = input.required<readonly Zona[]>();
  readonly tocar = output<Zona>();
  protected readonly zonas = ZONAS;

  protected marcada(zona: Zona): boolean {
    return this.marcadas().includes(zona);
  }
}
