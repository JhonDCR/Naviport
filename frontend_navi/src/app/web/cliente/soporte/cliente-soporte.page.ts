import { Component, DestroyRef, effect, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline, chatbubbleOutline, chevronDown, chevronForward, documentTextOutline, warningOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { erroresConsulta, type ErroresConsulta } from '../../../shared/formularios-cliente';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { dayLabel, type Tono } from '../envio';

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
  agente_aduanas: 'Trámite de aduana',
  supervisor: 'Envío y operación',
  fallo_app: 'Problema con la página',
  consulta_general: 'Consulta general',
};

const shortcuts = [
  { title: 'Sigue tu contenedor', text: 'Recorrido, fechas y documentos', photo: 'buque-portacontenedores-compacta', link: '/portal-cliente/envios', query: { estado: 'curso' } },
  { title: 'Pide una cotización', text: 'Ruta, contenedor y cantidad', photo: 'operacion-grua-rotterdam', link: '/portal-cliente/cotizaciones', query: { nueva: 1 } },
  { title: 'Elige tu contenedor', text: 'Medidas y usos de cada tipo', photo: 'patio-contenedores-frankfurt', link: '/contenedores' },
];

const states: { label: string; tone: Tono; text: string }[] = [
  { label: 'Programado', tone: 'pending', text: 'El viaje está confirmado y aún no zarpa.' },
  { label: 'En ruta', tone: 'info', text: 'Tu contenedor va a bordo hacia su destino.' },
  { label: 'Con retraso', tone: 'danger', text: 'Llegará después de la fecha prevista.' },
  { label: 'Entregado', tone: 'success', text: 'El viaje terminó.' },
];

const guides = [
  {
    question: '¿Cómo sé dónde está mi contenedor?',
    answer: 'Abre el envío para ver su recorrido, la fecha prevista de llegada y cada movimiento registrado.',
    action: 'Ver mis envíos', link: '/portal-cliente/envios',
  },
  {
    question: '¿Dónde descargo el manifiesto?',
    answer: 'En el detalle de cada envío, con el botón «Manifiesto». Puedes guardarlo en PDF.',
    action: 'Elegir un envío', link: '/portal-cliente/envios',
  },
  {
    question: '¿Cómo acepto una cotización?',
    answer: 'Cuando respondamos tu solicitud verás el precio y el botón «Revisar y aceptar».',
    action: 'Ver cotizaciones', link: '/portal-cliente/cotizaciones',
  },
  {
    question: '¿Cómo cambio mis datos o mi contraseña?',
    answer: 'Desde tu perfil, en el ícono de la persona de la barra superior.',
    action: 'Ir a mi perfil', link: '/portal-cliente/perfil',
  },
];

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
  imports: [IonIcon, RouterLink, WebSkeletonComponent],
  templateUrl: './cliente-soporte.page.html',
  styleUrl: './cliente-soporte.page.scss',
})
export class ClienteSoportePage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly reloadTrigger = signal(0);

  readonly tickets = signal<ClientTicket[]>([]);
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

  readonly prioridad = signal<TicketPriority>('media');
  readonly asunto = signal('');
  /** Contenedor por el que se consulta (`?contenedor=`), al llegar desde el detalle de un envío. */
  readonly contenedor = input<string>();
  readonly tipo = linkedSignal<TicketType>(() => this.contenedor() ? 'supervisor' : 'consulta_general');
  readonly codigoContenedor = linkedSignal(() => this.contenedor() ?? '');
  readonly mensaje = signal('');

  readonly icons = { chatbubbleOutline, chevronDown, chevronForward };
  readonly shortcuts = shortcuts;
  readonly states = states;
  readonly guides = guides;
  readonly typeLabels = typeLabels;
  readonly types = [
    { value: 'supervisor', label: 'Mi envío', icon: boatOutline },
    { value: 'agente_aduanas', label: 'Aduana', icon: documentTextOutline },
    { value: 'fallo_app', label: 'La página', icon: warningOutline },
    { value: 'consulta_general', label: 'Otra consulta', icon: chatbubbleOutline },
  ] as const;
  readonly priorities = [{ value: 'baja', label: 'Baja' }, { value: 'media', label: 'Media' }, { value: 'alta', label: 'Alta' }];
  readonly day = dayLabel;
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
      void this.loadContainers(account.accessToken, controller.signal);
    });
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
      this.attempted.set(false);
      this.fieldErrors.set({});
      this.notice.set('Recibimos tu consulta. La respuesta aparecerá en esta página.');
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
