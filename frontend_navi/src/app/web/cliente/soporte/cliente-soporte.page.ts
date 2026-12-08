import { DatePipe } from '@angular/common';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';

type TicketType = 'agente_aduanas' | 'supervisor' | 'fallo_app' | 'consulta_general';
type TicketPriority = 'baja' | 'media' | 'alta';
type TicketState = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';

interface ClientTicket {
  _id: string;
  codigo: string;
  tipo: TicketType;
  asunto: string;
  mensaje: string;
  estado: TicketState;
  prioridad: TicketPriority;
  codigoContenedor?: string;
  respuesta?: string;
  createdAt?: string;
}

const typeLabels: Record<TicketType, string> = {
  agente_aduanas: 'Agente de aduanas',
  supervisor: 'Supervisor operativo',
  fallo_app: 'Fallo de la aplicación',
  consulta_general: 'Consulta general',
};

const stateLabels: Record<TicketState, string> = {
  abierto: 'Abierto',
  en_proceso: 'En proceso',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado',
};

function apiError(payload: unknown, fallback: string): string {
  if (!isRecord(payload)) return fallback;
  const msg = payload['message'];
  if (typeof msg === 'string' && msg.trim()) return msg;
  if (Array.isArray(msg)) {
    const joined = msg.filter((item): item is string => typeof item === 'string').join(' ');
    if (joined) return joined;
  }
  return fallback;
}

@Component({
  selector: 'app-cliente-soporte',
  imports: [DatePipe, WebSkeletonComponent],
  template: `
    <header class="g-page-head">
      <div>
        <h1>Centro de soporte</h1>
        <p>Envía consultas a tu agente aduanero o equipo operativo y revisa el historial de respuestas.</p>
      </div>
      <button type="button" class="g-button" [disabled]="loading()" (click)="reload()">Actualizar</button>
    </header>

    <div class="support-layout">
      <section class="g-panel" aria-labelledby="new-ticket-title">
        <header class="g-panel-head">
          <div>
            <h2 id="new-ticket-title">Nueva solicitud</h2>
            <p class="g-muted">Te notificaremos cuando el equipo registre una respuesta.</p>
          </div>
        </header>

        <form class="ticket-form" novalidate (submit)="$event.preventDefault(); submit()">
          <label class="g-control">
            Tipo de solicitud
            <select [value]="tipo()" [disabled]="saving()" (change)="tipo.set($any($event.target).value)">
              <option value="agente_aduanas">Agente de aduanas</option>
              <option value="supervisor">Supervisor operativo</option>
              <option value="consulta_general">Consulta general</option>
              <option value="fallo_app">Fallo de la aplicación</option>
            </select>
          </label>

          <label class="g-control">
            Prioridad
            <select [value]="prioridad()" [disabled]="saving()" (change)="prioridad.set($any($event.target).value)">
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
            </select>
          </label>

          <label class="g-control full-span">
            Asunto
            <input type="text" [value]="asunto()" [disabled]="saving()"
              (input)="asunto.set($any($event.target).value); formError.set('')"
              placeholder="Ej. Consulta sobre liberación aduanera" required minlength="4">
          </label>

          <label class="g-control full-span">
            Código de contenedor (opcional)
            <input type="text" [value]="codigoContenedor()" [disabled]="saving()"
              (input)="codigoContenedor.set($any($event.target).value)"
              placeholder="Ej. #CN-9823">
          </label>

          <label class="g-control full-span">
            Detalle de la solicitud
            <textarea rows="4" [value]="mensaje()" [disabled]="saving()"
              (input)="mensaje.set($any($event.target).value); formError.set('')"
              placeholder="Describe tu consulta o novedad con el mayor detalle posible (mínimo 10 caracteres)" required minlength="10"></textarea>
          </label>

          @if (formError()) { <p class="support-error full-span" role="alert">{{ formError() }}</p> }
          @if (notice()) { <p class="support-notice full-span" role="status">{{ notice() }}</p> }

          <div class="form-actions full-span">
            <button type="submit" class="g-button" [disabled]="saving()">
              {{ saving() ? 'Enviando…' : 'Enviar solicitud' }}
            </button>
          </div>
        </form>
      </section>

      <section class="g-panel" aria-labelledby="my-tickets-title">
        <header class="g-panel-head">
          <div>
            <h2 id="my-tickets-title">Mis tickets</h2>
            <p class="g-muted">{{ tickets().length }} {{ tickets().length === 1 ? 'solicitud registrada' : 'solicitudes registradas' }}</p>
          </div>
        </header>

        @if (error()) { <p class="support-error" role="alert">{{ error() }}</p> }

        @if (loading()) {
          <app-web-skeleton label="Consultando tus solicitudes de soporte…" />
        } @else if (!tickets().length) {
          <p class="g-muted">Todavía no has enviado solicitudes de soporte.</p>
        } @else {
          <ul class="ticket-list">
            @for (ticket of tickets(); track ticket._id) {
              <li class="ticket-item">
                <div class="ticket-top">
                  <div>
                    <small class="ticket-code">{{ ticket.codigo }} · {{ typeLabels[ticket.tipo] ?? ticket.tipo }}</small>
                    <h3>{{ ticket.asunto }}</h3>
                  </div>
                  <span class="g-status" [attr.data-tone]="ticket.estado === 'resuelto' || ticket.estado === 'cerrado' ? 'success' : ticket.estado === 'en_proceso' ? 'info' : 'pending'">
                    {{ stateLabels[ticket.estado] ?? ticket.estado }}
                  </span>
                </div>
                <div class="ticket-meta">
                  <span>Prioridad: {{ ticket.prioridad }}</span>
                  @if (ticket.codigoContenedor) { <span>Contenedor {{ ticket.codigoContenedor }}</span> }
                  @if (ticket.createdAt) { <span>{{ ticket.createdAt | date:'dd/MM/yyyy HH:mm':'-0500' }}</span> }
                </div>
                <p class="ticket-msg">{{ ticket.mensaje }}</p>
                @if (ticket.respuesta) {
                  <div class="ticket-reply">
                    <strong>Respuesta de NaviPort</strong>
                    <p>{{ ticket.respuesta }}</p>
                  </div>
                }
              </li>
            }
          </ul>
        }
      </section>
    </div>
  `,
  styles: `
    :host { display: block; color: var(--g-ink); }
    .support-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr); gap: 20px; align-items: start; }
    .ticket-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .ticket-form textarea { width: 100%; padding: 8px 10px; border: 1px solid var(--g-line); border-radius: var(--web-control-radius); background: var(--g-white); color: var(--g-ink); font: inherit; }
    .full-span { grid-column: 1 / -1; }
    .form-actions { display: flex; justify-content: flex-end; }
    .support-notice { margin: 0; padding: 10px 12px; border-inline-start: 3px solid var(--web-status-success); border-radius: var(--web-control-radius); background: var(--web-status-success-bg); color: var(--web-status-success); font-size: var(--web-small); }
    .support-error { margin: 0; padding: 10px 12px; border-inline-start: 3px solid var(--web-status-danger); border-radius: var(--web-control-radius); background: var(--web-status-danger-bg); color: var(--web-status-danger); font-size: var(--web-small); }
    .ticket-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .ticket-item { padding: 14px; border: 1px solid var(--g-line); border-radius: var(--web-control-radius); background: var(--g-bg); display: grid; gap: 8px; }
    .ticket-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .ticket-top h3 { margin: 4px 0 0; font-size: 0.98rem; }
    .ticket-code { color: var(--g-muted); font-size: 0.76rem; font-weight: 600; }
    .ticket-meta { display: flex; flex-wrap: wrap; gap: 6px 14px; color: var(--g-muted); font-size: 0.8rem; }
    .ticket-msg { margin: 0; white-space: pre-wrap; font-size: var(--web-small); line-height: 1.5; }
    .ticket-reply { padding: 10px 12px; border-inline-start: 3px solid var(--web-status-info); border-radius: var(--web-control-radius); background: var(--g-white); }
    .ticket-reply p { margin: 4px 0 0; white-space: pre-wrap; font-size: var(--web-small); }
    @media (max-width: 900px) { .support-layout { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 560px) { .ticket-form { grid-template-columns: minmax(0, 1fr); } }
  `,
})
export class ClienteSoportePage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly reloadTrigger = signal(0);

  readonly tickets = signal<ClientTicket[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly notice = signal('');

  readonly tipo = signal<TicketType>('agente_aduanas');
  readonly prioridad = signal<TicketPriority>('media');
  readonly asunto = signal('');
  readonly codigoContenedor = signal('');
  readonly mensaje = signal('');

  readonly typeLabels = typeLabels;
  readonly stateLabels = stateLabels;

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      const account = this.sessions.session();
      this.reloadTrigger();
      if (account?.usuario.rol !== 'cliente') {
        this.tickets.set([]);
        this.loading.set(false);
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.loading.set(true);
      this.error.set('');
      void this.load(account.accessToken, controller.signal);
    });
  }

  reload(): void {
    this.reloadTrigger.update((value) => value + 1);
  }

  async submit(): Promise<void> {
    const account = this.sessions.session();
    if (!account || this.saving()) return;

    const asunto = this.asunto().trim();
    const mensaje = this.mensaje().trim();
    const codigoContenedor = this.codigoContenedor().trim();

    if (asunto.length < 4) {
      this.formError.set('Escribe un asunto de al menos 4 caracteres.');
      return;
    }
    if (mensaje.length < 10) {
      this.formError.set('Describe tu solicitud con al menos 10 caracteres.');
      return;
    }

    const body: Record<string, unknown> = {
      tipo: this.tipo(),
      prioridad: this.prioridad(),
      asunto,
      mensaje,
    };
    if (codigoContenedor) body['codigoContenedor'] = codigoContenedor;

    this.saving.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const response = await webRequest('soporte', {
        token: account.accessToken,
        method: 'POST',
        body,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.expireSession(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiError(errBody, 'No pudimos enviar la solicitud de soporte.'));
      }
      this.asunto.set('');
      this.codigoContenedor.set('');
      this.mensaje.set('');
      this.notice.set('Solicitud de soporte enviada correctamente.');
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No pudimos enviar el ticket.');
      }
    } finally {
      this.saving.set(false);
    }
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('soporte/mis-tickets', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.expireSession(token);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!Array.isArray(data)) throw new Error();
      this.tickets.set(data as ClientTicket[]);
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar tus tickets de soporte.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private expireSession(token: string): void {
    if (this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: this.router.url },
        replaceUrl: true,
      });
    }
  }
}
