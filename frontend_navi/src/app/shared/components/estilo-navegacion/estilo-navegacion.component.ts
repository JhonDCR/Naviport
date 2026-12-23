import { Component, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { ESTILOS_NAVEGACION, NavegacionService } from '../../../core/navegacion';

/**
 * «Editar barra y navegación» del Perfil: una fila más de Preferencias que se despliega con los cinco estilos.
 * Cerrada muestra el estilo en uso, así no hace falta abrirla para saberlo.
 */
@Component({
  selector: 'app-estilo-navegacion',
  imports: [IonIcon],
  styleUrl: './estilo-navegacion.component.scss',
  template: `
    <button type="button" class="fila" aria-controls="opciones-navegacion" [attr.aria-expanded]="abierto()" (click)="abierto.set(!abierto())">
      <span class="fila__icono" aria-hidden="true"><ion-icon name="options-outline"></ion-icon></span>
      <span class="opcion__texto"><strong>Editar barra y navegación</strong><span>{{ enUso() }}</span></span>
      <ion-icon class="fila__flecha" name="chevron-down" aria-hidden="true"></ion-icon>
    </button>
    <div id="opciones-navegacion" class="pliegue" [class.is-abierto]="abierto()" [inert]="!abierto()">
    <div class="opciones" role="radiogroup" aria-label="Estilo de navegación">
      @for (opcion of opciones; track opcion.id) {
        <label class="opcion">
          <input type="radio" name="estilo-navegacion" [value]="opcion.id" [checked]="navegacion.estilo() === opcion.id" (change)="navegacion.elegir(opcion.id)" />
          <span class="muestra es-{{ opcion.id }}" aria-hidden="true"><span class="muestra__nav"><i></i><i></i><i></i><i></i></span></span>
          <span class="opcion__texto"><strong>{{ opcion.nombre }}</strong><span>{{ opcion.detalle }}</span></span>
          <span class="marca" aria-hidden="true"><ion-icon name="checkmark"></ion-icon></span>
        </label>
      }
    </div>
    </div>
  `,
})
export class EstiloNavegacionComponent {
  protected readonly navegacion = inject(NavegacionService);
  protected readonly opciones = ESTILOS_NAVEGACION;
  protected readonly abierto = signal(false);
  protected readonly enUso = computed(() => this.opciones.find(({ id }) => id === this.navegacion.estilo())?.nombre);
}
