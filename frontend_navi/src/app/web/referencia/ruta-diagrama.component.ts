import { Component, input } from '@angular/core';

interface Stop { code: string; city: string; note: string; }
interface Lane { id: string; region: string; origin: Stop; legs: { sea: string; via?: string }[]; crossing: string; }

const destination: Stop = { code: 'ECGYE', city: 'Guayaquil', note: 'Puerto de llegada · Ecuador' };

/** Rutas de referencia hacia Guayaquil como tarjetas de itinerario (esquema, no un mapa a escala). */
const lanes: readonly Lane[] = [
  { id: 'shanghai', region: 'Desde China', origin: { code: 'CNSHA', city: 'Shanghái', note: 'Terminal Yangshan · China' },
    legs: [{ sea: 'Océano Pacífico' }], crossing: 'Directo por el Pacífico' },
  { id: 'miami', region: 'Desde Estados Unidos', origin: { code: 'USMIA', city: 'Miami', note: 'PortMiami · Estados Unidos' },
    legs: [{ sea: 'Mar Caribe', via: 'Canal de Panamá' }, { sea: 'Océano Pacífico' }], crossing: 'Canal de Panamá' },
];

@Component({
  selector: 'app-ruta-diagrama',
  template: `
    <ul class="lanes" role="list" aria-label="Rutas de referencia hacia Guayaquil">
      @for (lane of lanes; track lane.id) {
        <li class="lane">
          <header class="lane-head">
            <span class="region">{{ lane.region }}</span>
            <h3>{{ lane.origin.city }} <span aria-hidden="true">→</span><span class="visually-hidden">a</span> {{ destination.city }}</h3>
            <span class="codes" aria-hidden="true"><code>{{ lane.origin.code }}</code><i></i><code>{{ destination.code }}</code></span>
          </header>
          <ol class="itinerary" role="list" [attr.aria-label]="'Itinerario desde ' + lane.origin.city">
            <li class="stop origin">
              <strong>{{ lane.origin.city }}</strong>
              @if (detailed()) { <small>{{ lane.origin.note }}</small> } @else { <small>Puerto de origen</small> }
            </li>
            @for (leg of lane.legs; track leg.sea) {
              <li class="leg"><small>Navegación</small>{{ leg.sea }}</li>
              @if (leg.via) { <li class="via"><strong>{{ leg.via }}</strong><small>Paso entre el Caribe y el Pacífico</small></li> }
            }
            <li class="stop end">
              <strong>{{ destination.city }}</strong>
              <small>{{ detailed() ? destination.note : 'Puerto de llegada' }}</small>
            </li>
          </ol>
          <dl class="facts">
            <div><dt>Tramos marítimos</dt><dd>{{ lane.legs.length }}</dd></div>
            <div><dt>Paso</dt><dd>{{ lane.crossing }}</dd></div>
          </dl>
        </li>
      }
    </ul>
  `,
  styles: `
    :host { display: block; }
    .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .lanes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: var(--web-gap); margin: 0; padding: 0; list-style: none; }
    .lane {
      display: grid; grid-template-rows: auto 1fr auto; min-width: 0; overflow: hidden;
      border: 1px solid var(--web-line); border-radius: 14px; background: var(--navi-surface-card);
      box-shadow: 0 1px 2px rgb(15 23 42 / 4%);
    }
    .lane-head { display: grid; gap: 6px; padding: 18px 20px 16px; border-bottom: 1px solid var(--web-line); background: var(--brand-hero); }
    .region { color: var(--navi-text-secundario); font-size: var(--web-label); font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .lane-head h3 { margin: 0; font-size: 1.12rem; font-weight: 700; letter-spacing: -.02em; }
    .lane-head h3 span[aria-hidden] { color: var(--navi-text-secundario); font-weight: 500; }
    .codes { display: flex; align-items: center; gap: 8px; }
    .codes code { padding: 2px 7px; border: 1px solid var(--web-line); border-radius: 6px; background: var(--navi-surface-card); font-family: inherit; font-size: .7rem; font-weight: 700; letter-spacing: .08em; }
    .codes i { flex: 1; max-width: 64px; height: 0; border-top: 1.5px dashed var(--navi-text-secundario); opacity: .6; }

    // Itinerario vertical: puntos en la línea para los puertos, rombo para el paso y tramos en línea discontinua.
    .itinerary { display: grid; align-content: start; margin: 0; padding: 16px 20px 18px; list-style: none; }
    .itinerary li { position: relative; display: grid; align-content: start; gap: 1px; padding: 0 0 14px 28px; font-size: var(--web-small); font-weight: 600; }
    .itinerary li:last-child { padding-bottom: 0; }
    .itinerary li::before { content: ''; position: absolute; left: 6px; top: 16px; bottom: -2px; border-left: 2px solid var(--web-link); }
    .itinerary li:last-child::before { content: none; }
    .itinerary li.leg::before, .itinerary li:has(+ .leg)::before { border-left-style: dashed; }
    .itinerary li::after { content: ''; position: absolute; left: 0; top: 3px; width: 14px; height: 14px; box-sizing: border-box; border-radius: 50%; }
    .itinerary small { color: var(--navi-text-secundario); font-size: var(--web-label); font-weight: 500; }
    .stop strong { font-size: .98rem; }
    .origin::after { background: var(--web-link); box-shadow: 0 0 0 3px color-mix(in srgb, var(--web-link) 18%, transparent); }
    .end::after { border: 3px solid var(--brand-accent-strong); background: var(--navi-surface-card); }
    .leg { color: var(--navi-text-principal); }
    .leg small { order: -1; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; font-size: .66rem; }
    .leg::after { left: 4px; top: 7px; width: 6px; height: 6px; background: var(--navi-text-secundario); opacity: .6; }
    .via::after { left: 2px; top: 5px; width: 10px; height: 10px; border: 2px solid var(--web-link); border-radius: 2px; background: var(--navi-surface-card); rotate: 45deg; }

    .facts { display: grid; grid-template-columns: auto 1fr; gap: 0; margin: 0; border-top: 1px solid var(--web-line); }
    .facts > div { padding: 12px 20px; }
    .facts > div + div { border-inline-start: 1px solid var(--web-line); }
    .facts dt { color: var(--navi-text-secundario); font-size: var(--web-label); }
    .facts dd { margin: 2px 0 0; font-size: var(--web-small); font-weight: 700; }
  `,
})
export class RutaDiagramaComponent {
  /** Con detalle muestra terminal y país bajo cada puerto. */
  readonly detailed = input(false);
  readonly lanes = lanes;
  readonly destination = destination;
}
