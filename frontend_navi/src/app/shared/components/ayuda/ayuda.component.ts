import { Component, computed, input, signal } from '@angular/core';
import { IonIcon, IonModal } from '@ionic/angular';
import { AYUDA, type ClaveAyuda } from '../../../core/contenido/ayuda';

/**
 * Botón «?» de ayuda contextual. Abre una hoja sobria con qué hace la pantalla y sus pasos clave.
 * Uso: `<app-ayuda tema="escaner" />` (los textos viven en `core/contenido/ayuda.ts`).
 */
@Component({
  selector: 'app-ayuda',
  imports: [IonIcon, IonModal],
  styleUrl: './ayuda.component.scss',
  template: `
    <button type="button" class="ayuda-boton" [attr.aria-label]="'Ayuda: ' + contenido().titulo"
      aria-haspopup="dialog" (click)="abierta.set(true)">?</button>

    <ion-modal class="m-sheet-modal" [isOpen]="abierta()" (didDismiss)="abierta.set(false)"
      [initialBreakpoint]="1" [breakpoints]="[0, 1]">
      <ng-template>
        <section class="ayuda" role="dialog" aria-labelledby="ayuda-titulo" aria-describedby="ayuda-resumen">
          <header>
            <h2 id="ayuda-titulo">{{ contenido().titulo }}</h2>
            <button type="button" class="ayuda-cerrar" aria-label="Cerrar ayuda" (click)="abierta.set(false)">
              <ion-icon name="close" />
            </button>
          </header>
          <p id="ayuda-resumen">{{ contenido().resumen }}</p>
          <ol>
            @for (paso of contenido().pasos; track $index) {
              <li><span aria-hidden="true">{{ $index + 1 }}</span>{{ paso }}</li>
            }
          </ol>
          <button type="button" class="navi-btn navi-btn--secondary navi-btn--block" (click)="abierta.set(false)">Entendido</button>
        </section>
      </ng-template>
    </ion-modal>
  `,
})
export class AyudaComponent {
  readonly tema = input.required<ClaveAyuda>();
  protected readonly abierta = signal(false);
  protected readonly contenido = computed(() => AYUDA[this.tema()]);
}
