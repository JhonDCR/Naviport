import { Component, ViewEncapsulation, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline } from 'ionicons/icons';
import { WebThemeHost } from './web-theme';

@Component({
  selector: 'app-web-activity',
  imports: [IonIcon],
  hostDirectives: [WebThemeHost],
  // Estilos de toda la web, sin encapsular: el marco y las piezas comunes.
  styleUrls: ['./web-chrome.scss', './web-components.scss', './web-data.scss', './web-overlays.scss'],
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (startup()) {
      <div class="nav-web-startup" role="status">
        <ion-icon [icon]="boat" aria-hidden="true" />
        <strong>NaviPort</strong>
        <p>Preparando tu panel, un momento…</p>
        <progress aria-label="Preparando el panel"></progress>
      </div>
    } @else if (navigating()) {
      <div class="nav-web-route-progress" role="progressbar" aria-label="Cargando página"></div>
    }
  `,
})
export class WebActivityComponent {
  readonly startup = input(false);
  readonly boat = boatOutline;
  readonly navigating = computed(() => this.router.currentNavigation() !== null);
  private readonly router = inject(Router);
}
