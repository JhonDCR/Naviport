import { Component } from '@angular/core';
import { CalculadoraLlegadaComponent } from '../calculadora-llegada.component';
import { RutaDiagramaComponent } from '../ruta-diagrama.component';

/** Cuerpo de la guía de rutas: cálculo de la llegada, qué la retrasa, esquema de las dos líneas y qué revisar en cada tramo. */
@Component({
  selector: 'app-guia-rutas',
  imports: [CalculadoraLlegadaComponent, RutaDiagramaComponent],
  template: `
    <section class="block" aria-labelledby="rutas-calculo">
      <div class="block-head">
        <span class="block-kicker">Calculadora</span>
        <h2 id="rutas-calculo">¿Cuándo llegaría tu carga?</h2>
        <p>Elige el puerto y el día de salida. El buque recorre la misma ruta con la que seguimos los envíos: puedes girar el globo o adelantar el viaje.</p>
      </div>
      <app-calculadora-llegada />
      <p class="scheme-note">Cuenta solo la navegación. Deja unos días de margen para lo que te explicamos aquí abajo.</p>
    </section>

    <section class="block block-soft" aria-labelledby="rutas-margen">
      <div class="block-head">
        <span class="block-kicker">Sin sorpresas</span>
        <h2 id="rutas-margen">Por qué un barco llega más tarde</h2>
        <p>Una fecha estimada no es una promesa. Esto es lo que la mueve y lo que puedes hacer tú.</p>
      </div>
      <dl class="motivos">
        @for (motivo of motivos; track motivo.titulo) {
          <div><dt>{{ motivo.titulo }}</dt><dd>{{ motivo.texto }}</dd><dd class="haz">{{ motivo.haz }}</dd></div>
        }
      </dl>
    </section>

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
      position: relative; z-index: 1; display: grid; align-content: start; gap: 10px;
      padding: clamp(18px, 2.2vw, 24px); border: 1px solid var(--web-line); border-radius: 14px;
      background: var(--navi-surface-card); box-shadow: 0 1px 2px rgb(15 23 42 / 4%);
    }
    .leg-mark {
      display: grid; place-items: center; width: 32px; height: 32px; margin-bottom: 4px;
      border: 1px solid var(--web-line); border-radius: 50%; background: var(--navi-surface-card); color: var(--navi-text-principal);
      font-size: .85rem; font-weight: 700; font-variant-numeric: tabular-nums;
    }
    .legs p { color: var(--navi-text-secundario); font-size: var(--web-small); }
    // Motivos de retraso en filas: qué pasa y qué hacer.
    .motivos { margin: 0; border-top: 1px solid var(--web-line); }
    .motivos > div { display: grid; grid-template-columns: minmax(0, .7fr) minmax(0, 1fr) minmax(0, 1fr); gap: 6px 32px; padding: 18px 0; border-bottom: 1px solid var(--web-line); }
    .motivos dt { font-weight: 700; }
    .motivos dd { margin: 0; color: var(--navi-text-secundario); font-size: var(--web-small); line-height: 1.55; }
    .motivos .haz { color: var(--navi-text-principal); }
    @media (max-width: 760px) { .motivos > div { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 860px) {
      .legs { grid-template-columns: minmax(0, 1fr); }
      .legs::before { top: 40px; bottom: 40px; left: 39px; right: auto; border-top: 0; border-left: 2px dashed color-mix(in srgb, var(--web-link) 45%, transparent); }
    }
  `,
})
export class GuiaRutasComponent {
  readonly motivos = [
    { titulo: 'Mal tiempo', texto: 'El capitán rodea la tormenta o baja la velocidad para cuidar la carga.', haz: 'No prometas la entrega para el mismo día en que llega el buque.' },
    { titulo: 'Turno en el Canal de Panamá', texto: 'Solo afecta a los envíos desde Miami. Los buques cruzan por orden de reserva.', haz: 'Si tienes prisa, pregunta si el buque ya tiene su turno.' },
    { titulo: 'Puerto ocupado', texto: 'El buque ya está frente a Guayaquil, pero espera un muelle libre.', haz: 'Reserva el camión cuando el envío pase a «En puerto», no antes.' },
    { titulo: 'Revisión de aduana', texto: 'La carga puede quedarse para una inspección física o de documentos.', haz: 'Ten la factura y los permisos listos antes de la llegada.' },
  ];

  readonly legs = [
    { title: 'Antes de la salida',
      text: 'Confirma que el puerto de origen y el código del contenedor coinciden con tus documentos. El envío aparece como Programado.' },
    { title: 'En altamar',
      text: 'Tras el zarpe pasa a En ruta. Revisa la fecha y la ubicación del último evento registrado en el historial.' },
    { title: 'Llegando a Guayaquil',
      text: 'Comprueba si cambió la llegada estimada o si hay un aviso. Al atracar, el envío pasa a En puerto.' },
  ];
}
