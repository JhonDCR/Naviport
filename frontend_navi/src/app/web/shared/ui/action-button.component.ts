import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { createOutline, trashOutline } from 'ionicons/icons';

/** Botón (o enlace) de ícono para editar o eliminar un registro: suave en reposo, intenso al pasar el puntero. */
@Component({
  // eslint-disable-next-line @angular-eslint/component-selector -- Conserva el <button> o <a> nativo.
  selector: 'button[appAction], a[appAction]',
  imports: [IonIcon],
  template: '<ion-icon [icon]="icon()" aria-hidden="true" />',
  host: { '[attr.data-action]': 'appAction()', '[attr.aria-label]': 'label()', '[attr.title]': 'label()' },
  styles: `
    :host {
      --tone: var(--web-link);
      display: inline-grid; flex: none; place-items: center; box-sizing: border-box; width: 38px; height: 38px; min-height: 0; margin: 0; padding: 0;
      border: 1px solid var(--g-line); border-radius: var(--web-control-radius, 10px); background: var(--g-white); color: var(--g-ink);
      text-decoration: none; vertical-align: middle;
      cursor: pointer; transition: border-color 160ms ease-out, color 160ms ease-out, background-color 160ms ease-out;
    }
    :host([data-action='delete']) { --tone: var(--web-status-danger); color: var(--web-status-danger); }
    :host(:is(:hover, :focus-visible):not(:disabled)) { border-color: var(--tone); background: color-mix(in srgb, var(--tone) 8%, var(--g-white)); color: var(--tone); }
    :host(:focus-visible) { outline: var(--web-focus); outline-offset: 2px; }
    :host(:disabled) { opacity: .45; cursor: not-allowed; }
    ion-icon { font-size: 1.15rem; pointer-events: none; }
    @media (prefers-reduced-motion: reduce) { :host { transition: none; } }
  `,
})
export class ActionButtonComponent {
  readonly appAction = input.required<'edit' | 'delete'>();
  readonly label = input.required<string>();
  readonly icon = computed(() => this.appAction() === 'edit' ? createOutline : trashOutline);
}
