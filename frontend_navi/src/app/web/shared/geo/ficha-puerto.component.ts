import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline } from 'ionicons/icons';
import { GeoEstado } from './geo-estado';
import { fechaTexto } from './geo-textos';
import type { PuertoPanorama } from './geo.models';

/** Ventana lateral de un puerto: qué buques llegan, cuáles salen y cuándo. */
@Component({
  selector: 'app-ficha-puerto',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  host: { class: 'geo-detalle panel-detalle', role: 'complementary', 'aria-label': 'Datos del puerto' },
  template: `
    @let p = puerto();
    <header class="panel-cabecera">
      <p class="panel-tipo">Puerto{{ p.codigo ? ' ' + p.codigo : '' }}</p>
      <div class="panel-titulo"><h2>{{ p.ciudad }}</h2></div>
      <p class="panel-contexto">{{ p.nombre }}, {{ p.pais }}</p>
      <button class="geo-icono" type="button" aria-label="Cerrar" (click)="cerrar.emit()"><ion-icon [icon]="icono" aria-hidden="true" /></button>
    </header>
    <div class="panel-cuerpo">
      @for (grupo of grupos(); track grupo.titulo) {
        <section class="panel-seccion">
          <h3>{{ grupo.titulo }} ({{ grupo.filas.length }})</h3>
          @if (grupo.filas.length) {
            <ul class="geo-movimientos">
              @for (fila of grupo.filas; track fila.viajeId) {
                <li><button type="button" (click)="verBuque.emit(fila.viajeId)">
                  <b>{{ fila.buque }}</b><time [class.tarde]="fila.riesgo === 'tarde'">{{ fecha(fila.fecha) }}</time>
                  <small>{{ grupo.preposicion }} {{ fila.lugar }}</small>@if (fila.riesgo === 'tarde') { <small class="tarde">Con atraso</small> }
                </button></li>
              }
            </ul>
          } @else { <p>{{ grupo.vacio }}</p> }
        </section>
      }
      @if (enZona().length) {
        <section class="panel-seccion"><h3>Ahora en su zona</h3><p>{{ enZona().join(', ') }}</p></section>
      }
    </div>
    <footer class="panel-pie">
      @if (estado.esAdmin() && estado.zonaDePuerto().has(p.id)) { <button type="button" class="g-button g-button-secondary" (click)="editarZona.emit()">Editar zona</button> }
      <button type="button" class="g-button" (click)="planificar.emit()">Ruta desde aquí</button>
    </footer>
  `,
})
export class FichaPuertoComponent {
  readonly estado = inject(GeoEstado);
  readonly puerto = input.required<PuertoPanorama>();
  readonly cerrar = output();
  readonly verBuque = output<string>();
  readonly planificar = output();
  readonly editarZona = output();
  readonly icono = closeOutline;
  readonly fecha = fechaTexto;
  readonly grupos = computed(() => [
    { titulo: 'Llegan', preposicion: 'Desde', filas: this.puerto().llegan, vacio: 'No hay buques en camino a este puerto.' },
    { titulo: 'Salen', preposicion: 'Hacia', filas: this.puerto().salen, vacio: 'No hay salidas programadas.' },
  ]);
  readonly enZona = computed(() => {
    const zona = this.estado.zonaDePuerto().get(this.puerto().id);
    return zona ? this.estado.activos().filter(viaje => viaje.zonas.some(({ id }) => id === zona.id)).map(viaje => viaje.buque.nombre) : [];
  });
}
