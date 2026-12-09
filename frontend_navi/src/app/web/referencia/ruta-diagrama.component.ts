import { Component, input } from '@angular/core';

interface Stop { code: string; city: string; note: string; }
interface Lane { id: string; origin: Stop; legs: { sea: string; via?: string }[]; }

/** Esquema de líneas de las dos rutas de referencia hacia Guayaquil (no es un mapa a escala). */
const lanes: readonly Lane[] = [
  { id: 'shanghai', origin: { code: 'CNSHA', city: 'Shanghái', note: 'Terminal Yangshan · China' },
    legs: [{ sea: 'Océano Pacífico' }] },
  { id: 'miami', origin: { code: 'USMIA', city: 'Miami', note: 'PortMiami · Estados Unidos' },
    legs: [{ sea: 'Mar Caribe', via: 'Canal de Panamá' }, { sea: 'Pacífico' }] },
];

@Component({
  selector: 'app-ruta-diagrama',
  template: `
    <ol class="lanes" role="list" aria-label="Rutas de referencia hacia Guayaquil">
      @for (lane of lanes; track lane.id) {
        <li class="lane">
          <span class="stop origin">
            <small>{{ lane.origin.code }}</small>
            <strong>{{ lane.origin.city }}</strong>
            @if (detailed()) { <span>{{ lane.origin.note }}</span> }
          </span>
          <span class="legs">
            @for (leg of lane.legs; track leg.sea) {
              <span class="leg"><span class="sea">{{ leg.sea }}</span></span>
              @if (leg.via) { <span class="via"><i aria-hidden="true"></i>{{ leg.via }}</span> }
            }
          </span>
          <span class="stop end">
            <small>ECGYE</small>
            <strong>Guayaquil</strong>
            @if (detailed()) { <span>Puerto de llegada · Ecuador</span> }
          </span>
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; }
    .lanes { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
    .lane {
      display: grid;
      grid-template-columns: minmax(110px, auto) minmax(0, 1fr) minmax(110px, auto);
      align-items: center;
      gap: clamp(12px, 2vw, 24px);
      padding: clamp(16px, 2.2vw, 24px);
      border: 1px solid var(--web-line);
      border-radius: 14px;
      background: var(--navi-surface-card);
    }
    .stop { display: grid; gap: 2px; min-width: 0; }
    .stop small { color: var(--web-link); font-size: .7rem; font-weight: 700; letter-spacing: .1em; font-variant-numeric: tabular-nums; }
    .stop strong { font-size: 1.15rem; letter-spacing: -.02em; }
    .stop span { color: var(--navi-text-secundario); font-size: var(--web-label); }
    .end { text-align: end; }
    .legs { display: flex; align-items: center; min-width: 0; }
    // Cada tramo es una línea con su mar encima; los extremos llevan los puntos de origen y destino.
    .leg { position: relative; flex: 1 1 0; min-width: 40px; height: 2px; background: var(--web-link); }
    .leg:first-child::before, .leg:last-child::after {
      content: ''; position: absolute; top: 50%; width: 11px; height: 11px; border-radius: 50%; translate: 0 -50%;
    }
    .leg:first-child::before { left: -2px; background: var(--web-link); }
    .leg:last-child::after { right: -2px; border: 2px solid var(--brand-accent); background: var(--navi-surface-card); }
    .sea {
      position: absolute; bottom: 8px; left: 50%; translate: -50% 0;
      color: var(--navi-text-secundario); font-size: .7rem; font-weight: 600; letter-spacing: .02em; white-space: nowrap;
    }
    .via {
      display: grid; justify-items: center; gap: 6px; flex: none; margin-top: 22px; padding-inline: 6px;
      color: var(--navi-text-principal); font-size: .7rem; font-weight: 700; white-space: nowrap;
    }
    .via i { width: 12px; height: 12px; margin-top: -28px; border: 2px solid var(--web-link); border-radius: 3px; background: var(--navi-surface-card); rotate: 45deg; }
    @media (max-width: 620px) {
      .lane { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
      .legs { grid-column: 1 / -1; grid-row: 2; padding-block: 18px 4px; }
      .end { grid-row: 1; grid-column: 2; }
      .sea { font-size: .65rem; }
    }
  `,
})
export class RutaDiagramaComponent {
  /** Con detalle muestra terminal y país bajo cada puerto. */
  readonly detailed = input(false);
  readonly lanes = lanes;
}
