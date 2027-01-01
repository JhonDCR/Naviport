import { Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronDown, chevronUp, close, send } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { ApiError, SessionApi } from '../api/session-api';
import { formatDate, formatTime, relativeDay, sentence } from '../ui/format';
import { ChatSoporte } from './chat-soporte.service';
import { conversacion, estadoParaCliente, estadosEquipo, iniciales, isTicket, solicitante, type Mensaje, type Ticket, type TicketState } from './conversacion';

/** Cada cuánto se buscan mensajes nuevos: con la ventana abierta y con la ventana recogida. */
const abiertoMs = 4_000;
const recogidoMs = 15_000;
const roles: Record<string, string> = { cliente: 'Cliente', operador: 'Operador', gerente: 'Gerencia', admin: 'Administración' };

interface Globo extends Mensaje { mio: boolean; dia: string; hora: string; firma: string; sigue: boolean }

/** Ventanita de chat de soporte, abajo a la derecha: la misma para quien pregunta y para el equipo que atiende. */
@Component({
  selector: 'app-chat-soporte',
  imports: [IonIcon],
  templateUrl: './chat-soporte.component.html',
  styleUrl: './chat-soporte.component.scss',
  host: { slot: 'fixed' },
})
export class ChatSoporteComponent {
  private readonly api = inject(SessionApi);
  private readonly session = inject(WebSessionService).session;
  private readonly lifetime = new AbortController();
  private readonly lista = viewChild<ElementRef<HTMLElement>>('lista');
  private readonly caja = viewChild<ElementRef<HTMLTextAreaElement>>('caja');
  readonly chat = inject(ChatSoporte);
  readonly icons = { chevronDown, chevronUp, close, send };

  readonly equipo = computed(() => ['gerente', 'admin'].includes(this.session()?.usuario.rol ?? ''));
  readonly titulo = computed(() => { const ticket = this.chat.ticket(); return ticket && this.equipo() ? solicitante(ticket) : 'NaviPort'; });
  readonly avatar = computed(() => iniciales(this.titulo() === 'NaviPort' ? 'Navi Port' : this.titulo()));
  readonly rol = computed(() => this.equipo() ? roles[this.chat.ticket()?.rolUsuario ?? ''] ?? '' : 'Soporte');
  readonly estado = computed(() => { const ticket = this.chat.ticket(); return !ticket ? null : this.equipo() ? estadosEquipo[ticket.estado] : estadoParaCliente(ticket); });
  readonly referencia = computed(() => {
    const ticket = this.chat.ticket();
    return ticket ? [ticket.codigo, ticket.codigoContenedor && `Contenedor ${ticket.codigoContenedor}`].filter(Boolean).join(' · ') : '';
  });
  readonly globos = computed<Globo[]>(() => {
    const ticket = this.chat.ticket();
    if (!ticket) return [];
    const mios = this.equipo() ? 'equipo' : 'usuario';
    const yo = this.session()?.usuario.nombre;
    const mensajes = conversacion(ticket);
    return mensajes.map((mensaje, i) => {
      const [antes, despues] = [mensajes[i - 1], mensajes[i + 1]];
      const dia = formatDate(mensaje.fecha);
      const seguido = (otro?: Mensaje) => otro?.autor === mensaje.autor && otro.nombre === mensaje.nombre && formatDate(otro.fecha) === dia;
      const mio = mensaje.autor === mios;
      return {
        ...mensaje, mio, hora: formatTime(mensaje.fecha), sigue: !!seguido(despues),
        dia: antes && formatDate(antes.fecha) === dia ? '' : this.nombreDia(mensaje.fecha),
        // Del otro lado siempre se ve quién escribe; en el propio, solo si fue un compañero.
        firma: seguido(antes) || (mio ? !this.equipo() || mensaje.nombre === yo : this.equipo()) ? '' : mensaje.nombre,
      };
    });
  });

  readonly texto = signal('');
  /** Mensaje en camino: se ve al instante y vuelve a la caja si falla. */
  readonly enviando = signal('');
  readonly guardando = signal(false);
  readonly error = signal('');
  readonly nuevos = signal(0);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    const id = computed(() => this.chat.ticket()?._id);
    effect(() => {
      id();
      untracked(() => { this.texto.set(''); this.error.set(''); this.enviando.set(''); this.nuevos.set(0); });
    });
    effect(onCleanup => {
      const actual = id();
      if (!actual) return;
      const minimizado = this.chat.minimizado();
      if (!minimizado) { this.nuevos.set(0); void this.consultar(actual); }
      const timer = setInterval(() => { if (!document.hidden) void this.consultar(actual); }, minimizado ? recogidoMs : abiertoMs);
      onCleanup(() => clearInterval(timer));
    });
    const total = computed(() => this.globos().length);
    afterRenderEffect(() => {
      total(); this.enviando(); id();
      const lista = this.lista()?.nativeElement;
      lista?.scrollTo({ top: lista.scrollHeight });
    });
    afterRenderEffect(() => { id(); this.caja()?.nativeElement.focus({ preventScroll: true }); });
  }

  /** Intro envía; con Mayús hace un salto de línea. */
  tecla(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    void this.enviar();
  }

  async enviar(): Promise<void> {
    const ticket = this.chat.ticket();
    const texto = this.texto().trim();
    if (!ticket || !texto || this.enviando()) return;
    this.enviando.set(texto);
    this.texto.set('');
    this.error.set('');
    try {
      this.recibir(ticket._id, await this.api.call(`soporte/${ticket._id}/mensajes`, { method: 'POST', body: { texto }, signal: this.lifetime.signal }));
    } catch (error) {
      if (this.lifetime.signal.aborted || this.chat.ticket()?._id !== ticket._id) return;
      this.texto.update(nuevo => nuevo || texto);
      this.error.set(error instanceof ApiError && error.status === 409 ? error.message : 'No se envió. Revisa la conexión e inténtalo de nuevo.');
      if (error instanceof ApiError && error.status === 409) void this.consultar(ticket._id);
    } finally {
      if (this.chat.ticket()?._id === ticket._id) this.enviando.set('');
    }
  }

  async cambiarEstado(estado: Exclude<TicketState, 'abierto'>): Promise<void> {
    const ticket = this.chat.ticket();
    if (!ticket || this.guardando()) return;
    this.guardando.set(true);
    this.error.set('');
    try {
      this.recibir(ticket._id, await this.api.call(`soporte/${ticket._id}/estado`, { method: 'PATCH', body: { estado }, signal: this.lifetime.signal }));
    } catch {
      if (!this.lifetime.signal.aborted) this.error.set('No pudimos cambiar el estado.');
    } finally {
      this.guardando.set(false);
    }
  }

  private async consultar(id: string): Promise<void> {
    if (this.enviando() || this.guardando()) return;
    try {
      const data = await this.api.call(`soporte/${id}`, { signal: this.lifetime.signal });
      if (!this.enviando() && !this.guardando()) this.recibir(id, data);
    } catch { /* Se vuelve a intentar en la siguiente vuelta. */ }
  }

  private recibir(id: string, data: unknown): void {
    const antes = this.chat.ticket();
    if (!isTicket(data)) throw new Error('Respuesta no válida');
    if (antes?._id !== id) return;
    const [previos, mensajes] = [conversacion(antes), conversacion(data)];
    // Una consulta lenta no puede borrar lo que ya se envió.
    if (mensajes.length < previos.length || (mensajes.length === previos.length && data.estado === antes.estado)) return;
    if (this.chat.minimizado()) this.nuevos.update(nuevos => nuevos + mensajes.length - previos.length);
    this.chat.ticket.set(data satisfies Ticket);
  }

  private nombreDia(fecha?: string): string {
    const relativo = relativeDay(fecha);
    return relativo === 'hoy' || relativo === 'ayer' ? sentence(relativo) : formatDate(fecha);
  }
}
