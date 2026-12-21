import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { moonOutline, sunnyOutline } from 'ionicons/icons';
import { WebTheme } from './web-theme';

@Component({
  selector: 'app-web-theme-button',
  imports: [IonIcon],
  template: `
    <button type="button" aria-label="Tema oscuro" [attr.aria-pressed]="theme.dark()"
      [title]="theme.dark() ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'" (click)="theme.toggle()">
      <ion-icon [icon]="theme.dark() ? sun : moon" aria-hidden="true" />
    </button>
  `,
  styles: `
    :host { display: inline-flex; }
    button {
      display: inline-grid; place-items: center;
      width: var(--theme-button-width, 40px); height: var(--theme-button-height, 40px); padding: 0;
      border: 0; border-radius: var(--web-control-radius, 8px);
      background: transparent; color: inherit; cursor: pointer;
    }
    button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
    ion-icon { font-size: 1.2rem; }
  `,
})
export class WebThemeButtonComponent {
  readonly theme = inject(WebTheme);
  readonly sun = sunnyOutline;
  readonly moon = moonOutline;
}
