import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowForward } from 'ionicons/icons';

/** Cierre de una página pública: la única salida hacia la siguiente del recorrido. */
@Component({
  selector: 'app-siguiente',
  imports: [IonIcon, RouterLink],
  template: `
    <a [routerLink]="path()">
      <span><small>{{ motivo() }}</small>{{ label() }}</span>
      <ion-icon [icon]="arrow" aria-hidden="true" />
    </a>
  `,
  styleUrl: './siguiente.component.scss',
})
export class SiguienteComponent {
  readonly path = input.required<string>();
  readonly label = input.required<string>();
  readonly motivo = input('Sigue con');
  protected readonly arrow = arrowForward;
}
