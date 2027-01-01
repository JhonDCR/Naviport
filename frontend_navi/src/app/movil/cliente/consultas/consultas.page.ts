import { Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { PortadaComponent } from '../../../shared/components/portada/portada.component';
import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import { estadoParaCliente, isTicket, ultimo, type Ticket } from '../../../shared/soporte/conversacion';
import { fechaBreve } from '../../llegada';
import { Refrescable } from '../../refresco-de-pagina';

/** Consultas del cliente o solicitudes del operador: cada una abre su conversación. */
@Component({
  selector: 'app-consultas',
  imports: [IonIcon, PortadaComponent],
  template: `
    <app-portada foto="grua" [linea]="rol() === 'operador' ? 'Mis solicitudes' : 'Mis consultas'" [titulo]="titulo()" [frase]="frase()" volver (atras)="ir('/perfil')" />
    <div class="np-cuerpo">
      <button type="button" class="np-btn np-btn--azul nueva" (click)="ir('/perfil?soporte=1')"><ion-icon name="add" aria-hidden="true"></ion-icon>{{ rol() === 'operador' ? 'Nueva solicitud' : 'Nueva consulta' }}</button>
      @if (filas().length) {
        <div class="np-grupo"><h2>Conversaciones</h2></div>
        <div class="np-lista">
          @for (fila of filas(); track fila.id) {
            <button type="button" class="np-tarea" (click)="ir('/consultas/' + fila.id)">
              <i [class.es-respondida]="fila.respondida"><ion-icon name="chatbubbles-outline" aria-hidden="true"></ion-icon></i>
              <span><b>{{ fila.asunto }}</b><span class="texto">{{ fila.texto }}</span><span>{{ fila.estado }}, {{ fila.fecha }}</span></span>
              <ion-icon name="chevron-forward" aria-hidden="true"></ion-icon>
            </button>
          }
        </div>
      } @else if (loading()) {
        <div class="np-huesos" role="status" aria-label="Cargando tus consultas" style="margin-top: 20px">@for (n of [1, 2, 3]; track n) { <span class="navi-skeleton" style="height: 76px"></span> }</div>
      } @else {
        <div class="np-hoja np-mensaje" style="margin-top: 18px">
          @if (fallo()) {
            <strong>No pudimos cargar tus consultas</strong><p>Revisa la conexión y vuelve a intentarlo.</p>
            <button type="button" class="np-btn np-btn--azul" (click)="refrescar()">Reintentar</button>
          } @else { <strong>Sin consultas todavía</strong><p>{{ rol() === 'operador' ? 'Escribe a tu supervisor o avisa de un fallo de la app.' : 'Pregunta por un envío, la aduana o un pago.' }} Te respondemos aquí.</p> }
        </div>
      }
    </div>
  `,
  styles: `
    .nueva { display: flex; width: calc(100% - 2 * var(--m-page-x)); margin: 0 var(--m-page-x); }
    .np-tarea .texto { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 1; }
    i.es-respondida { background: var(--np-azul); color: #fff; }
  `,
})
export class ConsultasPage implements Refrescable {
  private readonly api = inject(NaviportApiService);
  private readonly router = inject(Router);
  readonly rol = input<'cliente' | 'operador'>('cliente');
  private readonly tickets = signal<Ticket[]>([]);
  readonly loading = signal(true);
  readonly fallo = signal(false);

  readonly filas = computed(() => this.tickets().map((ticket) => {
    const mensaje = ultimo(ticket);
    const estado = estadoParaCliente(ticket).label;
    return {
      id: ticket._id, asunto: ticket.asunto, texto: `${mensaje.autor === 'usuario' ? 'Tú' : 'NaviPort'}: ${mensaje.texto}`, estado, respondida: estado === 'Respondida',
      fecha: mensaje.fecha ? fechaBreve(fechaCorta(mensaje.fecha)) : 'sin fecha',
    };
  }));
  private readonly respondidas = computed(() => this.filas().filter(({ respondida }) => respondida).length);
  readonly titulo = computed(() => this.respondidas() ? `${this.respondidas()} ${this.respondidas() === 1 ? 'respuesta' : 'respuestas'}` : 'Te ayudamos');
  readonly frase = computed(() => this.respondidas() ? 'NaviPort ya te contestó' : 'Escríbenos y sigue la conversación aquí');

  constructor() {
    void this.refrescar();
  }

  async refrescar(): Promise<void> {
    this.loading.set(true);
    try {
      this.tickets.set((await this.api.get<unknown[]>('/soporte/mis-tickets')).filter(isTicket));
      this.fallo.set(false);
    } catch {
      this.fallo.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  ir(ruta: string): void {
    void this.router.navigateByUrl(`/${this.rol()}${ruta}`);
  }
}
