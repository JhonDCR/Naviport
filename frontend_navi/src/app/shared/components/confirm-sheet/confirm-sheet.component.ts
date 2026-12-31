import { Component, inject } from '@angular/core';
import { IonIcon, IonModal } from '@ionic/angular';
import { ConfirmacionService } from '../../../core/confirmacion.service';

/**
 * Hoja compacta de confirmación: pregunta, una línea de contexto y dos botones (salida segura y acción).
 * Se monta una vez por shell y la maneja `ConfirmacionService`.
 */
@Component({
  selector: 'app-confirm-sheet',
  imports: [IonIcon, IonModal],
  styleUrl: './confirm-sheet.component.scss',
  template: `
    <ion-modal class="m-sheet-modal" [isOpen]="confirmacion.actual() !== null" (didDismiss)="confirmacion.cancelar()"
      [initialBreakpoint]="1" [breakpoints]="[0, 1]">
      <ng-template>
        @if (confirmacion.actual(); as c) {
          <section class="confirmar" role="alertdialog" aria-labelledby="confirmar-titulo"
            [attr.aria-describedby]="c.detalle ? 'confirmar-detalle' : null">
            <header>
              <h2 id="confirmar-titulo">{{ c.titulo }}</h2>
              <button type="button" class="confirmar-cerrar" aria-label="Cerrar" (click)="confirmacion.cancelar()">
                <ion-icon name="close" />
              </button>
            </header>
            @if (c.detalle) { <p id="confirmar-detalle">{{ c.detalle }}</p> }
            <footer>
              <button type="button" class="navi-btn navi-btn--secondary" (click)="confirmacion.cancelar()">{{ c.seguro }}</button>
              <button type="button" class="navi-btn" [class.navi-btn--primary]="c.tono === 'normal'"
                [class.confirmar-peligro]="c.tono === 'peligro'" (click)="confirmacion.aceptar()">{{ c.accion }}</button>
            </footer>
          </section>
        }
      </ng-template>
    </ion-modal>
  `,
})
export class ConfirmSheetComponent {
  protected readonly confirmacion = inject(ConfirmacionService);
}
