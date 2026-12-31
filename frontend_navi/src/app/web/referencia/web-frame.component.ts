import { Component, ViewEncapsulation } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { WebFooterComponent } from '../web-footer.component';
import { WebHeaderComponent } from '../web-header.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebThemeHost } from '../shared/ui/web-theme';

@Component({
  selector: 'app-web-frame',
  hostDirectives: [WebThemeHost],
  template: `
    <app-web-activity />
    <ion-content class="reference web-public">
      <app-web-header />
      <main class="reference-width reference-main" tabindex="-1">
        <ng-content />
      </main>
      <app-web-footer />
    </ion-content>
  `,
  styleUrl: './web-frame.component.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [IonContent, WebFooterComponent, WebHeaderComponent, WebActivityComponent],
})
export class WebFrameComponent {}
