import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RutaDiagramaComponent } from '../ruta-diagrama.component';

/** Cuerpo de la guía de rutas: esquema de las dos líneas y qué revisar en cada tramo, con el lugar exacto del portal. */
@Component({
  selector: 'app-guia-rutas',
  imports: [RouterLink, RutaDiagramaComponent],
  template: `
    <section class="block" aria-labelledby="rutas-lineas">
      <div class="block-head">
        <span class="block-kicker">Dos orígenes, un destino</span>
        <h2 id="rutas-lineas">Por dónde viaja tu carga</h2>
        <p>Desde Shanghái el buque cruza el Pacífico; desde Miami baja por el Caribe y pasa el Canal de Panamá antes de seguir hacia Guayaquil.</p>
      </div>
      <app-ruta-diagrama [detailed]="true" />
      <p class="scheme-note">Esquema de referencia, no a escala. Las fechas reales están en la ficha de cada envío.</p>
    </section>

    <section class="block block-soft" aria-labelledby="rutas-tramos">
      <div class="block-head">
        <span class="block-kicker">Durante el viaje</span>
        <h2 id="rutas-tramos">Qué revisar en cada tramo</h2>
      </div>
      <ol class="legs" role="list">
        @for (leg of legs; track leg.title; let i = $index) {
          <li>
            <span class="leg-mark" aria-hidden="true">{{ i + 1 }}</span>
            <h3>{{ leg.title }}</h3>
            <p>{{ leg.text }}</p>
            <a class="leg-where" [routerLink]="leg.path">{{ leg.where }}</a>
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    :host { display: block; }
    .scheme-note { margin-top: 14px; color: var(--navi-text-secundario); font-size: var(--web-label); }
    // Pasos como tarjetas numeradas; una línea fina las une en escritorio.
    .legs { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--web-gap); margin: 0; padding: 0; list-style: none; }
    .legs::before { content: ''; position: absolute; z-index: 0; top: 39px; left: 40px; right: 40px; border-top: 2px dashed color-mix(in srgb, var(--web-link) 45%, transparent); }
    .legs li {
      position: relative; z-index: 1; display: grid; grid-template-rows: auto auto 1fr auto; gap: 10px;
      padding: clamp(18px, 2.2vw, 24px); border: 1px solid var(--web-line); border-radius: 14px;
      background: var(--navi-surface-card); box-shadow: 0 1px 2px rgb(15 23 42 / 4%);
    }
    .leg-mark {
      display: grid; place-items: center; width: 32px; height: 32px; margin-bottom: 4px;
      border-radius: 50%; background: var(--web-action); color: #fff;
      font-size: .85rem; font-weight: 700; font-variant-numeric: tabular-nums; box-shadow: 0 0 0 5px var(--navi-surface-card);
    }
    .legs li:last-child .leg-mark { background: var(--brand-accent-strong); color: var(--brand-on-accent-strong); }
    .legs p { color: var(--navi-text-secundario); font-size: var(--web-small); }
    .leg-where {
      display: inline-flex; align-items: center; justify-self: start; margin-top: 6px; padding: 7px 12px;
      border: 1px solid var(--web-line); border-radius: 8px; background: var(--navi-bg-app);
      font-size: var(--web-label); font-weight: 650; text-decoration: none;
      transition: border-color 140ms ease-out;
    }
    .leg-where:hover { border-color: var(--web-link); }
    @media (max-width: 860px) {
      .legs { grid-template-columns: minmax(0, 1fr); }
      .legs::before { top: 40px; bottom: 40px; left: 39px; right: auto; border-top: 0; border-left: 2px dashed color-mix(in srgb, var(--web-link) 45%, transparent); }
    }
    @media (prefers-reduced-motion: reduce) { .leg-where { transition: none; } }
  `,
})
export class GuiaRutasComponent {
  readonly legs = [
    { title: 'Antes de la salida', where: 'Mis envíos · buscar por puerto', path: '/portal-cliente/envios',
      text: 'Confirma que el puerto de origen y el código del contenedor coinciden con tus documentos. El envío aparece como Programado.' },
    { title: 'En altamar', where: 'Detalle del envío · historial', path: '/portal-cliente/envios',
      text: 'Tras el zarpe pasa a En ruta. Revisa la fecha y la ubicación del último evento registrado en el historial.' },
    { title: 'Llegando a Guayaquil', where: 'Notificaciones', path: '/portal-cliente/notificaciones',
      text: 'Comprueba si cambió la llegada estimada o si hay un aviso. Al atracar, el envío pasa a En puerto.' },
  ];
}
