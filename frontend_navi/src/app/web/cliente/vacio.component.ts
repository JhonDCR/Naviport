import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';

/** Estado vacío del Cliente: una ruta entre dos puertos con el ícono de la sección, un título y la acción proyectada. */
@Component({
  selector: 'app-vacio',
  imports: [IonIcon],
  host: { class: 'card empty' },
  template: `
    <div class="picture" aria-hidden="true">
      <svg viewBox="0 0 260 84" focusable="false">
        <path d="M14 66 C70 8 190 8 246 66" /><circle cx="14" cy="66" r="5" /><circle class="to" cx="246" cy="66" r="5" />
      </svg>
      <ion-icon [icon]="icon()" />
    </div>
    <h2>{{ heading() }}</h2>
    <ng-content />
  `,
  styles: `
    :host { align-content: center; min-height: 320px; }
    .picture { position: relative; width: min(260px, 80%); margin-bottom: 10px; }
    svg { display: block; width: 100%; fill: none; stroke: color-mix(in srgb, var(--web-link) 45%, var(--web-line)); stroke-width: 1.5; overflow: visible; }
    path { stroke-dasharray: 5 6; }
    circle { fill: var(--web-link); stroke: none; }
    .to { fill: var(--navi-surface-card); stroke: var(--web-link); stroke-width: 2; }
    ion-icon {
      position: absolute; top: 0; left: 50%; padding: 13px; translate: -50% -8%; border-radius: 50%;
      background: var(--web-status-info-bg); color: var(--web-link); font-size: 1.5rem; box-shadow: 0 0 0 8px var(--navi-surface-card);
    }
  `,
})
export class VacioComponent {
  readonly icon = input.required<string>();
  readonly heading = input.required<string>();
}
