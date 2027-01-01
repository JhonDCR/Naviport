import { Component, DestroyRef, afterRenderEffect, computed, effect, inject, input, linkedSignal, signal, untracked, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline, chatbubbleOutline, chevronDown, chevronForward, documentTextOutline, searchOutline, warningOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { erroresConsulta, type ErroresConsulta } from '../../../shared/formularios-cliente';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { dayLabel, normalize } from '../envio';
import { ChatSoporte } from '../../shared/soporte/chat-soporte.service';
import { estadoParaCliente, isTicket, ultimo, type Ticket, type TicketType } from '../../shared/soporte/conversacion';
import { VacioComponent } from '../vacio.component';
import { respuestas, temas, type Tema } from './respuestas';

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

/** Ayuda del Cliente: respuestas por tema con buscador y, aparte, sus consultas, que siguen en la ventana de chat. */
@Component({
  selector: 'app-cliente-soporte',
  imports: [IonIcon, PanelDetalleComponent, RouterLink, VacioComponent, WebSkeletonComponent],
  templateUrl: './cliente-soporte.page.html',
  styleUrl: './cliente-soporte.page.scss',
})
export class ClienteSoportePage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly reloadTrigger = signal(0);

  readonly tickets = signal<Ticket[]>([]);
  /** Contenedores del cliente: sugerencias del formulario. */
  readonly containers = signal<string[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  /** Errores de asunto y mensaje bajo cada campo, con las mismas reglas que la app móvil y el backend. */
  readonly fieldErrors = signal<ErroresConsulta>({});
  readonly attempted = signal(false);
  readonly notice = signal('');

  readonly urgente = signal(false);
  readonly asunto = signal('');
  /** Contenedor por el que se consulta (`?contenedor=`), al llegar desde el detalle de un envío. */
  readonly contenedor = input<string>();
  readonly tipo = linkedSignal<TicketType>(() => this.contenedor() ? 'supervisor' : 'consulta_general');
  readonly codigoContenedor = linkedSignal(() => this.contenedor() ?? '');
  readonly mensaje = signal('');
  /** Consulta que se abre al llegar desde un aviso (`?consulta=`). */
  readonly consulta = input<string>();

  private readonly formPanel = viewChild.required<PanelDetalleComponent>('formPanel');
  readonly view = signal<'respuestas' | 'consultas'>('respuestas');
  readonly topics = temas;
  readonly topic = signal<Tema>('envios');
  readonly search = signal('');
  /** Al buscar se miran todos los temas. */
  readonly answers = computed(() => {
    const words = normalize(this.search()).split(/\s+/).filter(Boolean);
    if (!words.length) return respuestas.filter(item => item.tema === this.topic());
    return respuestas.filter(item => {
      const text = normalize([item.pregunta, item.texto, ...(item.lista ?? []).map(({ nombre }) => nombre)].join(' '));
      return words.every(word => text.includes(word));
    });
  });
  readonly containerOptions = computed(() => [...new Set([...this.containers(), this.codigoContenedor()])].filter(Boolean));

  readonly icons = { chatbubbleOutline, chevronDown, chevronForward, searchOutline };
  readonly types = [
    { value: 'supervisor', label: 'Mi envío', icon: boatOutline },
    { value: 'agente_aduanas', label: 'Aduana', icon: documentTextOutline },
    { value: 'fallo_app', label: 'La página', icon: warningOutline },
    { value: 'consulta_general', label: 'Otra consulta', icon: chatbubbleOutline },
  ] as const;
  readonly day = dayLabel;
  readonly state = estadoParaCliente;
  readonly last = ultimo;
  readonly chat = inject(ChatSoporte);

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
      void this.loadContainers(account.accessToken, controller.signal);
    });
    effect(() => {
      const ticket = this.chat.ticket();
      if (ticket) untracked(() => this.tickets.update(tickets => tickets.map(item => item._id === ticket._id ? ticket : item)));
    });
    // `?contenedor=` abre el formulario ya escrito y `?consulta=`, la respuesta: se aplican una vez y se limpia la dirección.
    let handled = '';
    afterRenderEffect(() => {
      const [container, id] = [this.contenedor(), this.consulta()];
      const key = `${container ?? ''}|${id ?? ''}`;
      if (key === '|') { handled = ''; return; }
      if (key === handled || (id !== undefined && this.loading())) return;
      handled = key;
      if (container) {
        this.write();
        return;
      }
      this.view.set('consultas');
      const ticket = this.tickets().find(item => item._id === id);
      if (ticket) this.chat.abrir(ticket);
      void this.router.navigate(['/portal-cliente/soporte'], { replaceUrl: true });
    });
  }

  write(): void {
    this.notice.set('');
    this.formError.set('');
    this.formPanel().open();
  }

  /** Tras el primer intento, el error de cada campo se actualiza al escribir. */
  revalidate(): void {
    if (this.attempted()) this.fieldErrors.set(erroresConsulta({ asunto: this.asunto(), mensaje: this.mensaje() }));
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

    const errors = erroresConsulta({ asunto, mensaje });
    this.fieldErrors.set(errors);
    if (errors.asunto || errors.mensaje) {
      this.attempted.set(true);
      return;
    }

    const body: Record<string, unknown> = {
      tipo: this.tipo(),
      prioridad: this.urgente() ? 'alta' : 'media',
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
        throw new Error(apiError(errBody, 'No pudimos enviar tu consulta.'));
      }
      const created = await readWebData(response);
      this.asunto.set('');
      this.codigoContenedor.set('');
      this.mensaje.set('');
      this.urgente.set(false);
      this.formPanel().close();
      this.view.set('consultas');
      this.attempted.set(false);
      this.fieldErrors.set({});
      this.notice.set('Recibimos tu consulta. Te avisaremos en la campana cuando haya respuesta.');
      if (isTicket(created)) this.chat.abrir(created);
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No pudimos enviar tu consulta.');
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
      this.tickets.set(data.filter(isTicket));
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar tus consultas.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  /** Solo son sugerencias: si fallan, el campo sigue admitiendo texto. */
  private async loadContainers(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest('cargas/mis-cargas', { token, signal });
      const data = response.ok ? await readWebData(response) : null;
      if (signal.aborted || !Array.isArray(data)) return;
      this.containers.set(data.flatMap((item: unknown) => isRecord(item) && typeof item['codigoContenedor'] === 'string' ? item['codigoContenedor'] : []));
    } catch { /* Sin sugerencias. */ }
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
