import { Component, booleanAttribute, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { MobileShipment } from '../mobile.models';

interface Etapa {
  nombre: string;
  icono: string;
  clase: '' | 'es-hecha' | 'es-actual';
}

/** Cuatro etapas fijas; cuál es la actual sale del estado que ya calcula la app, no de eventos supuestos. */
export function etapasDe(estado: MobileShipment['status']): Etapa[] {
  const actual = { PROGRAMADO: 0, 'EN RUTA': 1, RETRASADO: 1, 'EN ADUANA': 2, ENTREGADO: 4 }[estado];
  return [['Salida', 'boat-outline'], ['En el mar', 'navigate'], ['Puerto', 'business-outline'], ['Entrega', 'cube-outline']]
    .map(([nombre, icono], i) => ({
      nombre,
      icono: i < actual ? 'checkmark' : icono,
      clase: i < actual ? 'es-hecha' : i === actual ? 'es-actual' : '',
    }));
}

/** Etapas del viaje, iguales en Inicio de Cliente y de Operador. */
@Component({
  selector: 'app-etapas',
  imports: [IonIcon],
  template: `
    <ol [class.es-estreno]="estreno()" aria-label="Etapas del viaje">
      @for (etapa of etapas(); track etapa.nombre) {
        <li class="{{ etapa.clase }}" [attr.aria-current]="etapa.clase === 'es-actual' ? 'step' : null">
          <i><ion-icon [name]="etapa.icono" aria-hidden="true"></ion-icon></i>
          <span>{{ etapa.nombre }}@if (etapa.clase === 'es-hecha') { <span class="np-lector">, hecha</span> }</span>
        </li>
      }
    </ol>
  `,
  styles: `
    :host { display: block; }
    ol { display: grid; grid-template-columns: repeat(4, 1fr); margin: 18px 0 14px; padding: 0; list-style: none; }
    li { --tramo: var(--np-linea); position: relative; color: var(--np-suave); font-size: 12px; font-weight: 500; text-align: center; }
    i { position: relative; z-index: 1; display: grid; place-items: center; width: 34px; height: 34px; margin: 0 auto 6px; border: 2px solid var(--np-linea); border-radius: 11px; background: var(--np-superficie); font-size: 17px; }
    /* Tramo desde la etapa anterior. */
    li + li::before { content: ''; position: absolute; top: 15px; right: 50%; width: 100%; height: 4px; background: var(--tramo); }
    li:is(.es-hecha, .es-actual) { --tramo: var(--np-azul); }
    .es-hecha i { border-color: var(--np-tinta); background: var(--np-tinta); color: var(--np-sobre-tinta); }
    .es-actual { color: var(--np-texto); font-weight: 600; }
    .es-actual i { border-color: var(--np-azul); background: var(--np-azul); color: #fff; }
    .es-estreno i { animation: np-aparece 220ms var(--np-curva) both; }
  `,
})
export class EtapasComponent {
  readonly estado = input.required<MobileShipment['status']>();
  /** Entran con un movimiento corto; solo la primera vez que se abre el panel. */
  readonly estreno = input(false, { transform: booleanAttribute });
  protected readonly etapas = computed(() => etapasDe(this.estado()));
}
