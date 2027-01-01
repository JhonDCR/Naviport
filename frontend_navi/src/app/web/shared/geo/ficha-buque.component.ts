import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { closeOutline } from 'ionicons/icons';
import { GeoEstado } from './geo-estado';
import { coloresEstado, coloresMar } from './geo-estilo';
import { kmAMillas } from './geo-math';
import { coordTexto, diaTexto, duracion, entero, fechaTexto, haceCuanto, metros } from './geo-textos';
import { GeoTiempo } from './geo-tiempo';
import { etiquetasEstado, etiquetasMar, type ViajeMapa } from './geo.models';

const millas = (km: number): string => `${entero.format(km)} km (${entero.format(kmAMillas(km))} millas)`;

/** Ventana lateral de un buque: cuándo llega, dónde está, qué mar le espera y qué lleva. */
@Component({
  selector: 'app-ficha-buque',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonIcon, RouterLink],
  host: { class: 'geo-detalle panel-detalle', role: 'complementary', 'aria-label': 'Datos del buque' },
  template: `
    @let v = viaje();
    <header class="panel-cabecera">
      <p class="panel-tipo">Viaje {{ v.codigo }}</p>
      <div class="panel-titulo"><h2>{{ v.buque.nombre }}</h2><span class="geo-estado" [style.--estado]="color()">{{ estados[v.estado] }}</span></div>
      <p class="panel-contexto">{{ v.origen.ciudad }} → {{ v.destino.ciudad }}</p>
      <button class="geo-icono" type="button" aria-label="Cerrar" (click)="cerrar.emit()"><ion-icon [icon]="icono" aria-hidden="true" /></button>
    </header>
    <div class="panel-cuerpo">
      <section class="panel-seccion">
        <p class="geo-llegada"><strong>{{ llegada().titulo }}</strong><span [class.tarde]="llegada().tarde">{{ llegada().detalle }}</span></p>
        <div class="geo-avance">
          <span class="geo-progreso"><span [style.width.%]="situacion().avance * 100" [style.background]="color()"></span></span>
          <p><span>{{ porcentaje() }} % recorrido</span><span>Faltan {{ restante() }}</span></p>
        </div>
      </section>
      @if (motivos().length) {
        <section class="panel-seccion">
          <h3>Por revisar</h3>
          <ul class="geo-motivos">@for (motivo of motivos(); track motivo.texto) { <li [class.alta]="motivo.nivel === 'alta'">{{ motivo.texto }}</li> }</ul>
        </section>
      }
      <section class="panel-seccion">
        <h3>{{ tiempo.enVivo() ? 'Dónde está' : 'Dónde estaría' }}</h3>
        <dl class="g-facts">
          <div class="is-wide"><dt>{{ tiempo.enVivo() ? 'Posición' : tiempo.texto() }}</dt><dd>{{ coordenadas() }}<small>{{ comoSeSabe() }}</small></dd></div>
          <div><dt>Velocidad</dt><dd>{{ v.nudos && situacion().fase === 'navegando' ? v.nudos + ' nudos' : 'Detenido' }}</dd></div>
          <div><dt>Rumbo</dt><dd>{{ rumbo() }}</dd></div>
          <div><dt>{{ v.estado === 'programado' ? 'Zarpa' : 'Zarpó' }}</dt><dd>{{ fecha(v.salida) }}</dd></div>
          <div><dt>Llegada prevista</dt><dd>{{ fecha(v.llegadaPrevista) }}</dd></div>
          <div class="is-wide"><dt>Ruta</dt><dd>{{ v.nombreRuta }}, {{ total() }}</dd></div>
        </dl>
      </section>
      @if (clima().length) {
        <section class="panel-seccion">
          <h3>Mar en su ruta</h3>
          <ul class="geo-mar">
            @for (punto of clima(); track punto.hora; let primero = $first) {
              <li><b>{{ primero ? 'Ahora' : dia(punto.hora) }}</b><span><i [style.background]="coloresMar[punto.estado]"></i>{{ mares[punto.estado] }}</span><span>{{ metros(punto.olasM) }}</span><span>{{ punto.vientoNudos }} nudos</span></li>
            }
          </ul>
          <p class="geo-fuente-datos">Altura de olas y viento. <a href="https://open-meteo.com/" target="_blank" rel="noopener">Datos de Open-Meteo.com</a></p>
        </section>
      }
      <section class="panel-seccion">
        <h3>Qué lleva</h3>
        @if (v.carga.contenedores) {
          <dl class="g-facts">
            <div><dt>Contenedores</dt><dd>{{ v.carga.contenedores }}</dd></div>
            <div><dt>Peso</dt><dd>{{ numero(v.carga.toneladas) }} t</dd></div>
            @if (v.carga.clientes.length) { <div class="is-wide"><dt>{{ v.carga.clientes.length === 1 ? 'Cliente' : 'Clientes' }}</dt><dd>{{ v.carga.clientes.join(', ') }}</dd></div> }
          </dl>
          @if (v.carga.muestra.length) {
            <ul class="geo-contenedores">
              @for (caja of v.carga.muestra; track caja.codigo) { <li><b>{{ caja.codigo }}</b><span>{{ caja.toneladas }} t</span></li> }
              @if (v.carga.registradas > v.carga.muestra.length) { <li>y {{ v.carga.registradas - v.carga.muestra.length }} más</li> }
            </ul>
          }
        } @else { <p>Todavía no tiene carga asignada.</p> }
      </section>
      <section class="panel-seccion">
        <h3>Buque</h3>
        <dl class="g-facts">
          <div><dt>IMO</dt><dd>{{ v.buque.imo || 'Sin registrar' }}</dd></div>
          <div><dt>Bandera</dt><dd>{{ v.buque.bandera || 'Sin registrar' }}</dd></div>
          @if (v.buque.capitan) { <div class="is-wide"><dt>Capitán</dt><dd>{{ v.buque.capitan }}</dd></div> }
        </dl>
      </section>
    </div>
    <footer class="panel-pie">
      @if (estado.modo === 'admin') {
        <a class="g-button g-button-secondary" routerLink="/admin/viajes" [queryParams]="{ ver: v.codigo }">Abrir viaje</a>
      } @else if (v.incidentes.length) {
        <a class="g-button g-button-secondary" routerLink="/gerente/incidentes">Ver incidentes</a>
      }
      <button type="button" class="g-button" (click)="verRuta.emit()">Ver ruta completa</button>
    </footer>
  `,
})
export class FichaBuqueComponent {
  readonly estado = inject(GeoEstado);
  readonly tiempo = inject(GeoTiempo);
  readonly viaje = input.required<ViajeMapa>();
  readonly cerrar = output();
  readonly verRuta = output();

  readonly icono = closeOutline;
  readonly estados = etiquetasEstado;
  readonly mares = etiquetasMar;
  readonly coloresMar = coloresMar;
  readonly fecha = fechaTexto;
  readonly dia = diaTexto;
  readonly metros = metros;
  readonly numero = (valor: number): string => entero.format(valor);

  readonly color = computed(() => coloresEstado[this.viaje().estado]);
  readonly motivos = computed(() => this.estado.motivos().get(this.viaje().id) ?? []);
  readonly clima = computed(() => this.estado.clima().puntos.filter(punto => punto.viajeId === this.viaje().id));
  readonly situacion = computed(() => this.tiempo.situacion(this.viaje()));
  readonly porcentaje = computed(() => Math.round(this.situacion().avance * 100));
  readonly restante = computed(() => millas(Math.max(0, this.viaje().rutaKm - this.situacion().km)));
  readonly total = computed(() => `${entero.format(this.viaje().rutaKm)} km`);
  readonly coordenadas = computed(() => coordTexto(this.situacion().coord));
  readonly rumbo = computed(() => this.situacion().fase === 'navegando' ? `${Math.round(this.situacion().rumbo)}° ${rosa(this.situacion().rumbo)}` : 'En puerto');

  readonly llegada = computed(() => {
    const { estado, destino, llegadaCalculada, llegadaPrevista, llegadaReal, diferenciaHoras, riesgo } = this.viaje();
    if (estado === 'terminado') return { titulo: `Llegó a ${destino.ciudad} el ${fechaTexto(llegadaReal ?? llegadaPrevista)}`, detalle: '', tarde: false };
    const horas = diferenciaHoras ?? 0;
    const detalle = Math.abs(horas) < 2 ? 'Según lo previsto' : `${duracion(horas)} ${horas > 0 ? 'después' : 'antes'} de lo previsto`;
    return { titulo: `Llegaría a ${destino.ciudad} el ${fechaTexto(llegadaCalculada ?? llegadaPrevista)}`, detalle, tarde: riesgo === 'tarde' };
  });

  /** De dónde sale la posición: un dato calculado no se presenta como si lo hubiera enviado el buque. */
  readonly comoSeSabe = computed(() => {
    const { posicion, estado } = this.viaje();
    if (!this.tiempo.enVivo()) return 'Calculada con su ruta y su velocidad';
    if (estado === 'programado') return 'En el puerto de salida';
    if (posicion.reportada === null) return 'Calculada por horario: todavía no reporta su posición';
    const hace = haceCuanto(posicion.reportada, this.estado.ahora());
    return posicion.origen === 'calculada' ? `Calculada desde su reporte de ${hace}` : `Reportada ${hace}`;
  });
}

const puntosCardinales = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const rosa = (grados: number): string => puntosCardinales[Math.round(grados / 45) % 8];
