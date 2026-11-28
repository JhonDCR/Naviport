import { Component, inject, input } from '@angular/core';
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
      @if (showLabel()) { <span>{{ theme.dark() ? 'Tema claro' : 'Tema oscuro' }}</span> }
    </button>
  `,
  styles: `
    :host { display: inline-flex; }
    button {
      display: inline-flex; align-items: center; gap: .6rem; justify-content: center;
      min-height: 44px; min-width: 44px; padding: 6px 10px;
      border: 1px solid currentColor; border-radius: var(--web-control-radius, 8px);
      background: transparent; color: inherit; font: inherit; font-size: .84rem; cursor: pointer;
    }
    button:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
    ion-icon { font-size: 1.12rem; flex: none; }
  `,
})
export class WebThemeButtonComponent {
  readonly theme = inject(WebTheme);
  readonly sun = sunnyOutline;
  readonly moon = moonOutline;
  readonly showLabel = input(false);
}
