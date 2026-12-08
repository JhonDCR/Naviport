import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';

type TicketState = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
type TicketStateFilter = 'todos' | TicketState;
type TicketType = 'agente_aduanas' | 'supervisor' | 'fallo_app' | 'consulta_general';

interface Ticket {
  _id: string;
  codigo: string;
  tipo: TicketType;
  asunto: string;
  mensaje: string;
  estado: TicketState;
  prioridad: string;
  rolUsuario?: string;
  codigoContenedor?: string;
  respuesta?: string;
  createdAt?: string;
  usuarioId?: string | { nombre?: string; correo?: string };
}

function isTicket(value: unknown): value is Ticket {
  const states: string[] = ['abierto', 'en_proceso', 'resuelto', 'cerrado'];
  const types: string[] = ['agente_aduanas', 'supervisor', 'fallo_app', 'consulta_general'];
  return isRecord(value)
    && typeof value['_id'] === 'string'
    && typeof value['codigo'] === 'string'
    && typeof value['tipo'] === 'string'
    && types.includes(value['tipo'])
    && typeof value['asunto'] === 'string'
    && typeof value['mensaje'] === 'string'
    && typeof value['estado'] === 'string'
    && states.includes(value['estado'])
    && typeof value['prioridad'] === 'string';
}

@Component({
  selector: 'app-support-inbox',
  imports: [DatePipe, WebSkeletonComponent],
  template: `
    <section class="support-page">
      <header class="page-head">
        <div>
          <span class="eyebrow">ATENCIÓN Y SEGUIMIENTO</span>
          <h1>Solicitudes de soporte</h1>
          <p>Responde a supervisión, incidencias de la app y consultas recibidas.</p>
        </div>
        <button type="button" class="refresh-button" [disabled]="loading()" (click)="reload()">
          {{ loading() ? 'Actualizando…' : 'Actualizar' }}
        </button>
      </header>

      <section class="support-toolbar" aria-label="Filtros de solicitudes">
        <label class="filter-field">
          Buscar por código, asunto o remitente
          <input
            type="search"
            [value]="search()"
            (input)="setSearch($event)"
            placeholder="Ej. SUP-101, aduanas, nombre…"
          >
        </label>
        <label class="filter-field">
          Estado
          <select [value]="stateFilter()" (change)="setStateFilter($event)">
            <option value="todos">Todos</option>
            <option value="abierto">Abierto</option>
            <option value="en_proceso">En proceso</option>
            <option value="resuelto">Resuelto</option>
            <option value="cerrado">Cerrado</option>
          </select>
        </label>
      </section>

      <p class="notice" role="status">{{ notice() }}</p>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      @if (loading()) {
        <app-web-skeleton label="Cargando solicitudes de soporte…" />
      } @else if (!tickets().length && !error()) {
        <p class="empty-state">No hay tickets recibidos.</p>
      } @else if (!filteredTickets().length && !error()) {
        <div class="empty-state empty-filtered">
          <p>No hay solicitudes que coincidan con los filtros seleccionados.</p>
          <button type="button" class="secondary-button" (click)="clearFilters()">Limpiar filtros</button>
        </div>
      } @else {
        <div class="ticket-list">
          @for (ticket of filteredTickets(); track ticket._id) {
            <article class="ticket-card">
              <header class="ticket-head">
                <div>
                  <span class="ticket-code">{{ ticket.codigo }} · {{ typeLabel(ticket.tipo) }}</span>
                  <h2>{{ ticket.asunto }}</h2>
                </div>
                <span class="state-badge" [attr.data-state]="ticket.estado">{{ stateLabel(ticket.estado) }}</span>
              </header>

              <div class="ticket-meta">
                <span>De: {{ requester(ticket) }}</span>
                <span>Prioridad: {{ ticket.prioridad }}</span>
                @if (ticket.createdAt) {
                  <span>{{ ticket.createdAt | date:'dd/MM/yyyy HH:mm':'-0500' }}</span>
                }
                @if (ticket.codigoContenedor) { <span>Contenedor {{ ticket.codigoContenedor }}</span> }
              </div>

              <p class="ticket-message">{{ ticket.mensaje }}</p>
              @if (ticket.respuesta) {
                <div class="previous-reply">
                  <strong>Respuesta enviada</strong>
                  <p>{{ ticket.respuesta }}</p>
                </div>
              }

              @if (ticket.estado !== 'cerrado') {
                <div class="reply-form">
                  <label [for]="'reply-' + ticket._id">Respuesta</label>
                  <textarea
                    [id]="'reply-' + ticket._id"
                    rows="3"
                    [value]="draft(ticket._id)"
                    (input)="setDraft(ticket._id, $event)"
                    placeholder="Escribe una respuesta para el solicitante (mínimo 5 caracteres)"
                  ></textarea>
                  <div class="reply-actions">
                    <label [for]="'state-' + ticket._id">Estado al responder</label>
                    <select
                      [id]="'state-' + ticket._id"
                      [value]="replyState(ticket)"
                      (change)="setReplyState(ticket._id, $event)"
                    >
                      <option value="en_proceso">En proceso</option>
                      <option value="resuelto">Resuelto</option>
                      <option value="cerrado">Cerrado</option>
                    </select>
                    <button
                      type="button"
                      [disabled]="pending() === ticket._id"
                      (click)="reply(ticket)"
                    >
                      {{ pending() === ticket._id ? 'Enviando…' : 'Responder' }}
                    </button>
                  </div>
                </div>
              }
            </article>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host { display:block; color:var(--g-ink); }
    .support-page { display:grid; gap:18px; padding:24px; color:var(--g-ink); }
    .page-head,.ticket-head,.reply-actions { display:flex; align-items:center; justify-content:space-between; gap:16px; }
    .page-head h1 { margin:4px 0; font-size:clamp(1.5rem,3vw,2rem); color:var(--g-ink); }
    .page-head p,.ticket-meta { color:var(--g-muted); }
    .page-head p { margin:0; }
    .eyebrow,.ticket-code { color:var(--g-muted); font-size:.75rem; font-weight:700; letter-spacing:.06em; }
    .support-toolbar { display:grid; grid-template-columns:minmax(220px,1fr) minmax(170px,240px); gap:12px; padding:16px; border:1px solid var(--g-line); border-radius:16px; background:var(--g-white); }
    .filter-field { display:grid; gap:6px; font-size:.82rem; font-weight:600; color:var(--g-muted); }
    .refresh-button,.reply-actions button { min-height:40px; padding:8px 14px; border:1px solid var(--web-action,#0054e6); border-radius:10px; background:var(--web-action,#0054e6); color:var(--web-ink-on-navy,#f5f8fc); font:inherit; font-weight:700; cursor:pointer; }
    .refresh-button:hover:not(:disabled),.reply-actions button:hover:not(:disabled) { background:var(--web-action-hover,#0045bd); border-color:var(--web-action-hover,#0045bd); }
    .secondary-button { min-height:38px; padding:8px 14px; border:1px solid var(--g-line); border-radius:10px; background:var(--g-white); color:var(--g-ink); font:inherit; font-weight:600; cursor:pointer; }
    .secondary-button:hover:not(:disabled) { background:var(--g-bg); border-color:var(--web-link); }
    button:disabled { cursor:wait; opacity:.6; }
    .notice { margin:0; padding:12px; border-inline-start:3px solid var(--web-status-success); border-radius:10px; background:var(--web-status-success-bg); color:var(--web-status-success); }
    .notice:empty { display:none; }
    .error { margin:0; padding:12px; border-inline-start:3px solid var(--web-status-danger); border-radius:10px; background:var(--web-status-danger-bg); color:var(--web-status-danger); }
    .empty-state,.ticket-card { padding:18px; border:1px solid var(--g-line); border-radius:16px; background:var(--g-white); color:var(--g-ink); }
    .empty-filtered { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
    .empty-filtered p { margin:0; color:var(--g-muted); }
    .ticket-list { display:grid; gap:14px; }
    .ticket-head { align-items:flex-start; }
    .ticket-head h2 { margin:6px 0 0; font-size:1.05rem; color:var(--g-ink); }
    .state-badge { flex:0 0 auto; padding:5px 10px; border-radius:99px; background:var(--g-bg); color:var(--g-ink); font-size:.78rem; font-weight:700; }
    .state-badge[data-state=abierto] { color:var(--web-status-pending); background:var(--web-status-pending-bg); }
    .state-badge[data-state=en_proceso] { color:var(--web-status-info); background:var(--web-status-info-bg); }
    .state-badge[data-state=resuelto],.state-badge[data-state=cerrado] { color:var(--web-status-success); background:var(--web-status-success-bg); }
    .ticket-meta { display:flex; flex-wrap:wrap; gap:8px 16px; margin:14px 0; font-size:.82rem; }
    .ticket-message,.previous-reply p { white-space:pre-wrap; line-height:1.55; color:var(--g-ink); }
    .previous-reply { margin-top:14px; padding:12px; border:1px solid var(--g-line); border-inline-start:3px solid var(--web-status-info); border-radius:12px; background:var(--g-bg); color:var(--g-ink); }
    .previous-reply p { margin:6px 0 0; }
    .reply-form { display:grid; gap:8px; margin-top:18px; }
    .reply-form label { color:var(--g-muted); font-size:.82rem; font-weight:600; }
    input[type=search],textarea,select { width:100%; min-height:42px; padding:10px 12px; border:1px solid var(--g-line); border-radius:10px; background:var(--g-white); color:var(--g-ink); color-scheme:inherit; font:inherit; }
    input[type=search]::placeholder,textarea::placeholder { color:var(--g-muted); }
    .reply-actions { justify-content:flex-start; flex-wrap:wrap; }
    .reply-actions label { margin-right:auto; }
    .reply-actions select { width:auto; min-width:150px; }
    @media (max-width:600px) {
      .support-page { padding:16px; }
      .page-head { align-items:flex-start; flex-direction:column; }
      .support-toolbar { grid-template-columns:1fr; }
      .ticket-head { flex-direction:column; }
      .reply-actions { align-items:stretch; }
      .reply-actions label { flex-basis:100%; }
      .reply-actions select,.reply-actions button { flex:1; }
    }
  `,
})
export class SupportInboxPage {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly reloadRequest = signal(0);

  readonly tickets = signal<Ticket[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly notice = signal('');
  readonly pending = signal('');
  readonly drafts = signal<Record<string, string>>({});
  readonly replyStates = signal<Record<string, Exclude<TicketState, 'abierto'>>>({});
  readonly search = signal('');
  readonly stateFilter = signal<TicketStateFilter>('todos');
  readonly filteredTickets = computed(() => {
    const state = this.stateFilter();
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return this.tickets().filter((ticket) => {
      if (state !== 'todos' && ticket.estado !== state) return false;
      if (!query) return true;
      const haystack = [
        ticket.codigo,
        ticket.asunto,
        this.requester(ticket),
        ticket.codigoContenedor ?? '',
      ].join(' ').toLocaleLowerCase('es-EC');
      return haystack.includes(query);
    });
  });

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());
    effect((onCleanup) => {
      this.reloadRequest();
      const account = this.session.session();
      if (!account || !['gerente', 'admin'].includes(account.usuario.rol)) {
        this.tickets.set([]);
        this.error.set('Inicia sesión con una cuenta de gerente o administrador.');
        this.loading.set(false);
        return;
      }

      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.load(account.accessToken, controller.signal);
    });
  }

  reload(): void {
    this.reloadRequest.update((value) => value + 1);
  }

  setSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  setStateFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as TicketStateFilter;
    this.stateFilter.set(value);
  }

  clearFilters(): void {
    this.search.set('');
    this.stateFilter.set('todos');
  }

  typeLabel(type: TicketType): string {
    const labels: Record<TicketType, string> = {
      agente_aduanas: 'Agente de aduanas',
      supervisor: 'Supervisor',
      fallo_app: 'Fallo de la app',
      consulta_general: 'Consulta general',
    };
    return labels[type];
  }

  stateLabel(state: TicketState): string {
    const labels: Record<TicketState, string> = {
      abierto: 'Abierto',
      en_proceso: 'En proceso',
      resuelto: 'Resuelto',
      cerrado: 'Cerrado',
    };
    return labels[state];
  }

  requester(ticket: Ticket): string {
    if (typeof ticket.usuarioId === 'string') return ticket.usuarioId;
    return ticket.usuarioId?.nombre || ticket.usuarioId?.correo || ticket.rolUsuario || 'Usuario';
  }

  draft(id: string): string {
    return this.drafts()[id] ?? '';
  }

  setDraft(id: string, event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.drafts.update((drafts) => ({ ...drafts, [id]: value }));
  }

  replyState(ticket: Ticket): Exclude<TicketState, 'abierto'> {
    return this.replyStates()[ticket._id]
      ?? (ticket.estado === 'abierto' ? 'en_proceso' : 'resuelto');
  }

  setReplyState(id: string, event: Event): void {
    const value = (event.target as HTMLSelectElement).value as Exclude<TicketState, 'abierto'>;
    this.replyStates.update((states) => ({ ...states, [id]: value }));
  }

  async reply(ticket: Ticket): Promise<void> {
    const account = this.session.session();
    const responseText = this.draft(ticket._id).trim();
    if (!account || this.pending()) return;
    if (responseText.length < 5) {
      this.error.set('La respuesta debe tener al menos 5 caracteres.');
      return;
    }

    this.pending.set(ticket._id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`soporte/${encodeURIComponent(ticket._id)}/responder`, {
        token: account.accessToken,
        method: 'PATCH',
        body: { respuesta: responseText, estado: this.replyState(ticket) },
        signal: this.lifetime.signal,
      });
      if (this.lifetime.signal.aborted) return;
      if (response.status === 401) {
        this.expireSession(account.accessToken);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (this.lifetime.signal.aborted) return;
      if (!isTicket(data)) throw new Error();
      this.tickets.update((tickets) => tickets.map((item) => item._id === data._id ? data : item));
      this.drafts.update((drafts) => ({ ...drafts, [ticket._id]: '' }));
      this.notice.set(`Respuesta enviada al solicitante del ticket ${ticket.codigo}.`);
    } catch {
      if (!this.lifetime.signal.aborted) {
        this.error.set('No se pudo enviar la respuesta. El ticket no se marcó como atendido.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.pending.set('');
    }
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const response = await webRequest('soporte', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.expireSession(token);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (signal.aborted) return;
      if (!Array.isArray(data) || !data.every(isTicket)) throw new Error();
      this.tickets.set(data);
    } catch {
      if (!signal.aborted) {
        this.error.set('No se pudieron cargar los tickets. Comprueba la conexión e inténtalo de nuevo.');
      }
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private expireSession(token: string): void {
    if (this.session.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: this.router.url },
        replaceUrl: true,
      });
    }
  }
}
