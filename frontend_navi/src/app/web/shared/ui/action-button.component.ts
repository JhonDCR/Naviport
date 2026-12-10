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
      --soft: #dcf3e4; --soft-ink: #17693a; --strong: #1a7f45;
      display: inline-grid; flex: none; place-items: center; box-sizing: border-box; width: 38px; height: 38px; min-height: 0; margin: 0; padding: 0;
      border: 0; border-radius: 10px; background: var(--soft); color: var(--soft-ink); text-decoration: none; vertical-align: middle;
      cursor: pointer; transition: background-color 160ms ease-out, color 160ms ease-out;
    }
    :host([data-action='delete']) { --soft: #fde4e6; --soft-ink: #b4232f; --strong: #c62836; }
    :host-context(.nav-web-dark) { --soft: #1c3f2e; --soft-ink: #86dfa9; }
    :host-context(.nav-web-dark)[data-action='delete'] { --soft: #4a242b; --soft-ink: #ffa3ac; }
    :host(:is(:hover, :focus-visible):not(:disabled)) { background: var(--strong); color: #fff; }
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
