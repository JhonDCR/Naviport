import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline } from 'ionicons/icons';
import { GeoEdicion } from './geo-edicion';
import { GeoEstado } from './geo-estado';
import { etiquetasImagen, imagenesLugar, rutaImagen } from './geo-lugares';
import { etiquetasTipo } from './geo.models';

/** Ventana lateral para crear o editar una zona. */
@Component({
  selector: 'app-formulario-zona',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon],
  host: { class: 'geo-detalle panel-detalle', role: 'complementary', 'aria-label': 'Zona del mapa' },
  template: `
    @if (edicion.borrador(); as z) {
      <header class="panel-cabecera">
        <p class="panel-tipo">{{ tipos[z.tipo] }}</p>
        <div class="panel-titulo"><h2>{{ z.id ? z.nombre || 'Editar zona' : 'Nueva zona' }}</h2></div>
        <p class="panel-contexto">Arrastra el marcador para moverla.</p>
        <button class="geo-icono" type="button" aria-label="Cerrar sin guardar" (click)="cerrar.emit()"><ion-icon [icon]="icono" aria-hidden="true" /></button>
      </header>
      <div class="panel-cuerpo">
        <form id="geo-zona" class="geo-formulario" (submit)="$event.preventDefault(); guardar.emit()">
          <label class="ancho">Nombre <input required maxlength="80" [value]="z.nombre" (input)="edicion.cambiar('nombre', $any($event.target).value)" /></label>
          <label class="ancho">Tipo
            <select (change)="edicion.cambiar('tipo', $any($event.target).value)">@for (tipo of estado.tiposPermitidos(); track tipo) { <option [value]="tipo" [selected]="tipo === z.tipo">{{ tipos[tipo] }}</option> }</select>
          </label>
          @if (z.zona) {
            <div class="geo-contorno ancho"><span>Contorno libre<small>{{ edicion.zona() }}</small></span><button type="button" class="g-button g-button-secondary" (click)="edicion.cambiar('zona', null); edicion.cambiar('radioKm', 50)">Cambiar a círculo</button></div>
          } @else {
            <label class="ancho"><span>Radio <b>{{ z.radioKm }} km</b></span><input type="range" min="0" max="500" step="5" [value]="z.radioKm" (input)="edicion.cambiar('radioKm', numero($any($event.target).value))" /></label>
          }
          <label>Latitud <input type="number" step="0.00001" min="-90" max="90" [value]="z.lat" (input)="edicion.cambiar('lat', numero($any($event.target).value))" /></label>
          <label>Longitud <input type="number" step="0.00001" min="-180" max="180" [value]="z.lng" (input)="edicion.cambiar('lng', numero($any($event.target).value))" /></label>
          @if (z.tipo === 'puerto') {
            <label class="ancho">Código del puerto <input maxlength="5" [value]="z.codigo" placeholder="ECGYE" (input)="edicion.cambiar('codigo', $any($event.target).value.toUpperCase())" /></label>
          }
          <label class="ancho">Imagen
            <select (change)="edicion.cambiar('imagen', $any($event.target).value || null)"><option value="" [selected]="!z.imagen">Según el tipo</option>@for (clave of imagenes; track clave) { <option [value]="clave" [selected]="clave === z.imagen">{{ nombresImagen[clave] }}</option> }</select>
          </label>
          <img class="geo-lugar ancho" [src]="ruta(edicion.imagen())" alt="" />
          <label class="ancho">Notas <textarea rows="3" maxlength="500" [value]="z.notas" (input)="edicion.cambiar('notas', $any($event.target).value)"></textarea></label>
          @if (edicion.error()) { <p class="geo-error ancho" role="alert">{{ edicion.error() }}</p> }
        </form>
      </div>
      <footer class="panel-pie">
        @if (z.id && estado.esAdmin()) { <button type="button" class="g-button g-button-secondary geo-peligro" (click)="eliminar.emit()">Eliminar</button> }
        <button type="button" class="g-button g-button-secondary" (click)="cerrar.emit()">Cancelar</button>
        <button type="submit" form="geo-zona" class="g-button" [disabled]="edicion.guardando()">{{ edicion.guardando() ? 'Guardando…' : 'Guardar' }}</button>
      </footer>
    }
  `,
})
export class FormularioZonaComponent {
  readonly estado = inject(GeoEstado);
  readonly edicion = inject(GeoEdicion);
  readonly cerrar = output();
  readonly guardar = output();
  readonly eliminar = output();
  readonly icono = closeOutline;
  readonly tipos = etiquetasTipo;
  readonly imagenes = imagenesLugar;
  readonly nombresImagen = etiquetasImagen;
  readonly ruta = rutaImagen;

  /** Un campo numérico vacío no es 0: se valida como «falta». */
  numero(valor: string): number {
    return valor.trim() === '' ? Number.NaN : Number(valor);
  }
}
