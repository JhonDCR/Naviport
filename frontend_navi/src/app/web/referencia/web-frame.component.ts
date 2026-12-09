import { Component, ViewEncapsulation, input, viewChild } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { WebFooterComponent } from '../web-footer.component';
import { WebHeaderComponent } from '../web-header.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebThemeHost } from '../shared/ui/web-theme';

@Component({
  selector: 'app-web-frame',
  hostDirectives: [WebThemeHost],
  template: `
    @if (!portal()) { <app-web-activity /> }
    <ion-content class="reference" [class.web-public]="!portal()" [class.client-portal]="portal()"
      [class.list-viewport]="portal() && listViewport()">
      @if (!portal()) { <app-web-header /> }
      <main class="reference-width reference-main" tabindex="-1">
        <ng-content />
      </main>
      @if (!portal()) { <app-web-footer /> }
    </ion-content>
  `,
  styleUrl: './web-frame.component.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [IonContent, WebFooterComponent, WebHeaderComponent, WebActivityComponent],
})
export class WebFrameComponent {
  readonly portal = input(false);
  readonly listViewport = input(false);
  private readonly viewport = viewChild.required(IonContent);

  getScrollElement(): Promise<HTMLElement> {
    return this.viewport().getScrollElement();
  }
}
