import { Component, computed, inject } from '@angular/core';
import { IonIcon, IonModal } from '@ionic/angular';
import { ayudaParaPermiso, type Permiso, PermisosService } from '../../../core/permisos/permisos';
import { PermisoPromptService } from '../../../core/permisos/permiso-prompt.service';

/** Por qué se pide cada permiso, en palabras de quien lo concede (la explicación va antes del diálogo del sistema). */
const MOTIVOS: Record<Permiso, { icono: string; titulo: string; motivo: string; sinPermiso: string }> = {
  camara: {
    icono: 'camera-outline',
    titulo: 'Usar la cámara',
    motivo: 'NaviPort lee el código del contenedor con la cámara y se analiza en tu teléfono. Las fotos solo se envían cuando guardas una inspección.',
    sinPermiso: 'Sin la cámara puedes escribir el código a mano.',
  },
  notificaciones: {
    icono: 'notifications-outline',
    titulo: 'Recibir avisos',
    motivo: 'Te avisamos cuando cambia el estado de uno de tus envíos o llega una novedad que requiere acción.',
    sinPermiso: 'Sin avisos, los cambios los verás al abrir la app.',
  },
};

/**
 * Hoja única para pedir permisos: primero explica el motivo; si el sistema ya no puede preguntar, guía a los
 * ajustes. Se monta una vez por shell y la maneja `PermisoPromptService`. Cierra con la `X`, «Ahora no», el
 * fondo o el gesto, y en todos los casos la app sigue funcionando.
 */
@Component({
  selector: 'app-permiso-sheet',
  imports: [IonIcon, IonModal],
  styleUrl: './permiso-sheet.component.scss',
  template: `
    <ion-modal class="m-sheet-modal" [isOpen]="solicitud() !== null" (didDismiss)="prompt.descartar()"
      [initialBreakpoint]="1" [breakpoints]="[0, 1]">
      <ng-template>
        @if (solicitud(); as s) {
          <section class="permiso" role="dialog" [attr.aria-label]="info().titulo">
            <header class="permiso-cabecera">
              <span class="permiso-icono" aria-hidden="true"><ion-icon [name]="info().icono" /></span>
              <button type="button" class="permiso-cerrar" aria-label="Cerrar" (click)="prompt.descartar()">
                <ion-icon name="close" />
              </button>
            </header>
            @if (s.estado === 'por-preguntar') {
              <h2>{{ info().titulo }}</h2>
              <p>{{ info().motivo }}</p>
              <p class="permiso-nota">{{ info().sinPermiso }}</p>
              <button type="button" class="navi-btn navi-btn--primary navi-btn--block" [disabled]="prompt.esperandoSistema()"
                (click)="prompt.permitir()">Permitir</button>
            } @else {
              <h2>El permiso está desactivado</h2>
              <p>{{ ayuda() }}</p>
              <p class="permiso-nota">{{ info().sinPermiso }}</p>
              <button type="button" class="navi-btn navi-btn--primary navi-btn--block" (click)="prompt.reintentar()">Ya lo activé</button>
            }
            <button type="button" class="navi-btn navi-btn--text navi-btn--block" (click)="prompt.descartar()">Ahora no</button>
          </section>
        }
      </ng-template>
    </ion-modal>
  `,
})
export class PermisoSheetComponent {
  protected readonly prompt = inject(PermisoPromptService);
  private readonly permisos = inject(PermisosService);
  protected readonly solicitud = this.prompt.solicitud;
  /** Último permiso mostrado: se conserva mientras la hoja se cierra para que el texto no parpadee. */
  private ultimo: Permiso = 'camara';
  protected readonly info = computed(() => {
    const actual = this.solicitud();
    if (actual) this.ultimo = actual.permiso;
    return MOTIVOS[this.ultimo];
  });
  protected readonly ayuda = computed(() => ayudaParaPermiso(this.ultimo, this.permisos.nativo));
}
