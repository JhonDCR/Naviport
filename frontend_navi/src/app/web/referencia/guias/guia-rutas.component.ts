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
    .legs { position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: clamp(20px, 3vw, 40px); margin: 0; padding: 0; list-style: none; }
    // Línea que une los tres puntos, detrás de los números.
    .legs::before { content: ''; position: absolute; top: 19px; left: 20px; right: calc((100% - 2 * clamp(20px, 3vw, 40px)) / 3 - 20px); height: 2px; background: repeating-linear-gradient(90deg, var(--web-link) 0 8px, transparent 8px 14px); opacity: .5; }
    .legs li { position: relative; display: grid; align-content: start; gap: 10px; }
    .leg-mark {
      display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 8px;
      border: 2px solid var(--web-link); border-radius: 50%; background: var(--navi-bg-app);
      color: var(--web-link); font-weight: 700;
    }
    .legs li:last-child .leg-mark { border-color: var(--brand-accent); background: var(--brand-navy); color: var(--brand-accent); }
    .legs p { color: var(--navi-text-secundario); font-size: var(--web-small); }
    .leg-where {
      justify-self: start; margin-top: 4px; padding: 6px 10px; border: 1px solid var(--web-line); border-radius: 8px;
      background: var(--navi-surface-card); font-size: var(--web-label); font-weight: 650; text-decoration: none;
      transition: border-color 140ms ease-out;
    }
    .leg-where:hover { border-color: var(--web-link); }
    @media (max-width: 760px) {
      .legs { grid-template-columns: minmax(0, 1fr); }
      .legs::before { top: 20px; bottom: 20px; left: 19px; right: auto; width: 2px; height: auto; background: repeating-linear-gradient(180deg, var(--web-link) 0 8px, transparent 8px 14px); }
      .legs li { padding-left: 60px; }
      .leg-mark { position: absolute; left: 0; top: 0; }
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
