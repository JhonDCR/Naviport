import { Component } from '@angular/core';

/** Buque en dique seco mientras lo reparan: un soldador trabaja en el casco y la grúa trae la plancha nueva. Mismo dibujo plano que la grúa de «Preparar la carga». */
@Component({
  selector: 'app-dibujo-buque-taller',
  template: `
    <svg viewBox="0 0 480 262" role="img" aria-label="Buque en reparación dentro del dique seco">
      <!-- Dique -->
      <path class="suelo" d="M6 226H474V244q0 10-10 10H16Q6 254 6 244z" />
      <path class="ambar" d="M82 226l6-22h22l6 22zM150 226l6-22h22l6 22zM322 226l6-22h22l6 22z" />

      <!-- Grúa de taller -->
      <path class="acero" d="M436 226L440 30h12l4 196z" />
      <path class="acero" d="M226 22H468V32H226z" />
      <path class="tirante" d="M446 24V6L262 24M446 6l20 18" />
      <path class="acero" d="M430 32h30v20q0 4-4 4h-22q-4 0-4-4z" /><path class="ventana" d="M435 37h15v12h-15z" />
      <path class="rojo" d="M458 32h14v16h-14z" />

      <!-- Buque -->
      <path class="rojo" d="M66 46H86V70H66z" /><path class="ambar" d="M66 52H86V58H66z" />
      <path class="claro" d="M54 66H104V84H112V124H48V84H54z" />
      <path class="ventana" d="M60 72h38v6H60zM56 91h48v6H56zM56 105h48v6H56z" />
      <path class="acero" d="M150 124V96h5v28zM152 96l44-12 1 4-42 13z" />
      <path class="casco" d="M28 122H408L386 166H40z" />
      <path class="ambar" d="M31.500 133H402.500L400.500 138H33z" />
      <path class="rojo" d="M39 164H387L372 204H66Q44 202 39 164z" />
      <path class="claro" d="M44 184h-12q-8-12 0-22q5 8 12 10z" /><path class="tinta" d="M42 176h12v6H42z" />

      <!-- Hueco del casco con sus cuadernas -->
      <path class="hueco" d="M232 142h78v44h-78z" />
      <path class="cuaderna" d="M248 142v44M264 142v44M280 142v44M296 142v44M232 164h78" />

      <!-- Plancha nueva, colgada -->
      <g class="cuelga">
        <path class="cable" d="M284 32V58M284 58L256 78M284 58L312 78" />
        <path class="claro" d="M248 78h72v32h-72z" />
        <path class="remache" d="M254 84h.1M268 84h.1M282 84h.1M296 84h.1M314 84h.1M254 104h.1M268 104h.1M282 104h.1M296 104h.1M314 104h.1" />
      </g>

      <!-- Andamio y soldador -->
      <path class="tirante" d="M196 226V150M308 226V192M196 226L308 192M196 192L308 226" />
      <path class="ambar" d="M188 188H316V195H188z" />
      <g>
        <path class="azul" d="M204 188v-18q0-9 9-9t9 9v18h-6v-12h-5v12z" />
        <path class="brazo" d="M215 168l14 2" />
        <circle class="piel" cx="213" cy="153" r="7" /><path class="ambar" d="M204.500 151q1-9 9-9t9 9z" /><path class="tinta" d="M214 151h8v8q-7 0-8-8z" />
        <path class="tinta" d="M227 167l9-3 1 3-9 4z" />
      </g>
      <g class="chispas">
        <path d="M238 164l-9-9M238 164l-3-14M238 164l9-11M238 164l13 0M238 164l8 10M238 164l-4 13" />
        <circle cx="238" cy="164" r="4" />
      </g>

      <!-- Conos -->
      <path class="rojo" d="M20 226l7-20h4l7 20zM398 226l7-20h4l7 20z" /><path class="blanco" d="M24 215h10l1.500 4h-13zM402 215h10l1.500 4h-13z" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
      --tinta: #111418; --acero: #2b3b51; --claro: #cfd8df; --casco: #1c2a3e; --suelo: #cbd3da; --hueco: #0c1420;
      --ambar: #ffb000; --rojo: #dd3a26; --azul: #2f6fe0;
    }
    :host-context(.navi-dark) {
      --tinta: #f3f7fb; --acero: #aeb8c1; --claro: #f3f7fb; --casco: #4a5663; --suelo: #3d444c; --hueco: #16191d;
      --ambar: #ffb703; --rojo: #f0452f; --azul: #4c82f0;
    }
    svg { display: block; width: 100%; max-width: 440px; height: auto; margin-inline: auto; overflow: visible; }
    .tinta { fill: var(--tinta); } .acero { fill: var(--acero); } .claro { fill: var(--claro); } .casco { fill: var(--casco); }
    .suelo { fill: var(--suelo); } .ambar { fill: var(--ambar); } .rojo { fill: var(--rojo); } .azul { fill: var(--azul); }
    .hueco { fill: var(--hueco); } .blanco { fill: #fff; } .ventana { fill: #ffb703; } .piel { fill: #d99a6c; }
    .tirante, .cable, .cuaderna, .brazo, .remache, .chispas path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .tirante { stroke: var(--acero); stroke-width: 3; }
    .cable { stroke: var(--tinta); stroke-width: 2.2; }
    .cuaderna { stroke: #7d8893; stroke-width: 3; }
    .brazo { stroke: var(--azul); stroke-width: 5; }
    .remache { stroke: #6d7a86; stroke-width: 3.4; }
    .chispas path { stroke: #ffd24a; stroke-width: 2.6; }
    .chispas circle { fill: #fff6cf; }
    .chispas { transform-origin: 238px 164px; animation: soldar 900ms steps(2, jump-none) infinite; }
    .cuelga { transform-origin: 284px 32px; animation: mecer 4s ease-in-out infinite alternate; }
    @keyframes soldar { 0% { transform: scale(.55) rotate(0); } 50% { transform: scale(1.15) rotate(28deg); } 100% { transform: scale(.8) rotate(-16deg); } }
    @keyframes mecer { from { transform: rotate(-2deg); } to { transform: rotate(2deg); } }
    @media (prefers-reduced-motion: reduce) { .chispas, .cuelga { animation: none; } }
  `,
})
export class DibujoBuqueTallerComponent {}
