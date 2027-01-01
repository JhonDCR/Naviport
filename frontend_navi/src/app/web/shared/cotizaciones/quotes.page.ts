import { FechaCortaPipe } from '../../../shared/fecha-corta.pipe';
import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { downloadFile } from '../ui/download-file';
import { generadoEl, tablaExcel } from '../documentos/tabla-excel';
import { fileDay, formatMoney, sentence, timeAgo } from '../ui/format';
import { PaginasComponent, paginate } from '../ui/paginas.component';
import { PanelDetalleComponent } from '../ui/panel-detalle.component';
import { GloboEnvioComponent, hayGlobo } from '../../cliente/globo-envio.component';

type Status = 'pendiente' | 'aprobada' | 'rechazada';
type Decision = Exclude<Status, 'pendiente'>;
export interface Quote {
  _id: string;
  clienteId?: string;
  clienteNombre?: string;
  origen: string;
  destino: string;
  tipo: string;
  cantidad: number;
  detalle?: string;
  estado: Status;
  mensaje?: string;
  montoUSD?: number;
  decididoEn?: string;
  aceptadaEn?: string;
  pagoSimulado?: {
    estado: 'aprobado' | 'rechazado';
    referencia: string;
    fecha: string;
    montoUSD: number;
    simulado: true;
  };
  createdAt: string;
}
const statusLabels: Record<Status, string> = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' };
const plural: Record<Status, string> = { pendiente: 'Pendientes', aprobada: 'Aprobadas', rechazada: 'Rechazadas' };

/** Cotizaciones de Administración y base del Cliente (`ClienteCotizacionesPage`), que aporta su propia plantilla. */
@Component({
  selector: 'app-quotes-page',
  imports: [FechaCortaPipe, GloboEnvioComponent, IonIcon, PaginasComponent, PanelDetalleComponent, RouterLink, WebSkeletonComponent],
  templateUrl: './quotes.page.html',
  styleUrl: './quotes.page.scss',
})
export class QuotesPage {
  readonly money = formatMoney;
  readonly containers = (count: number): string => count === 1 ? '1 contenedor' : `${count} contenedores`;
  protected readonly session = inject(WebSessionService);
  private readonly lifetime = new AbortController();
  private readonly reloadRequest = signal(0);
  private preserveErrorOnNextReload = false;
  protected readonly router = inject(Router);
  protected readonly route = inject(ActivatedRoute);
  protected readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly requestDialog = viewChild<ElementRef<HTMLDialogElement>>('requestDialog');
  readonly client = this.route.snapshot.data['quoteRole'] === 'cliente';
  readonly selectedId = computed(() => {
    const id = this.query().get('solicitud');
    return this.client && id && /^[a-f\d]{24}$/i.test(id) ? id : '';
  });
  readonly quotes = signal<Quote[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly notice = signal('');
  readonly filter = signal<Status | ''>(this.client ? '' : 'pendiente');
  readonly decision = signal<{ id: string; status: Decision } | null>(null);
  readonly quoteValid = signal(false);
  readonly labels = statusLabels;
  readonly statuses = ['pendiente', 'aprobada', 'rechazada'] as const;
  readonly adminIcons = { refresh: refreshOutline };
  /** Pestañas de estado con su cantidad; «Todas» al final. */
  readonly filterOptions = computed(() => {
    const quotes = this.quotes();
    return [
      ...this.statuses.map(status => ({ value: status, label: plural[status], count: quotes.filter(item => item.estado === status).length })),
      { value: '' as const, label: 'Todas', count: quotes.length },
    ];
  });
  readonly visible = computed(() => this.quotes().filter(item => this.selectedId()
    ? item._id === this.selectedId() : !this.filter() || item.estado === this.filter()));

  // --- Ficha de Administración ---
  private readonly detail = viewChild<PanelDetalleComponent>('detail');
  readonly tones: Record<Status, string> = { pendiente: 'pending', aprobada: 'success', rechazada: 'danger' };
  readonly sentence = sentence;
  readonly ago = timeAgo;
  readonly pages = paginate(this.visible, 12);
  readonly shownId = signal('');
  readonly currentQuote = computed(() => this.quotes().find(item => item._id === this.shownId()) ?? null);
  /** Monto que se está escribiendo, para ver cuánto es por contenedor. */
  readonly typed = signal(0);
  readonly globe = computed(() => {
    const quote = this.currentQuote();
    if (!quote) return null;
    const [origen, destino] = [quote.origen, quote.destino].map(ciudad => ({ ciudad, detalle: ciudad, punto: null }));
    return hayGlobo(origen, destino) ? { origen, destino } : null;
  });
  /** Últimos precios aprobados en la misma ruta: la referencia para fijar el nuevo. */
  readonly similar = computed(() => {
    const quote = this.currentQuote();
    const same = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' }) === 0;
    return !quote ? [] : this.quotes()
      .filter(item => item.estado === 'aprobada' && item.montoUSD && item.cantidad > 0 && same(item.origen, quote.origen) && same(item.destino, quote.destino))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
      .map(item => ({ ...item, each: item.montoUSD! / item.cantidad }));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    effect(onCleanup => {
      this.reloadRequest();
      const account = this.session.session();
      if (account?.usuario.rol !== (this.client ? 'cliente' : 'admin')) {
        this.quotes.set([]);
        this.loading.set(false);
        return;
      }
      const preserveError = this.preserveErrorOnNextReload;
      this.preserveErrorOnNextReload = false;
      const request = new AbortController();
      this.loading.set(true);
      if (!preserveError) this.error.set('');
      void this.load(account.accessToken, request.signal);
      onCleanup(() => request.abort());
    });
  }

  reload(preserveError = false): void {
    this.preserveErrorOnNextReload = preserveError;
    this.reloadRequest.update(value => value + 1);
  }

  openRequest(): void {
    this.formError.set('');
    this.quoteValid.set(false);
    this.requestDialog()?.nativeElement.showModal();
  }

  closeRequest(): void {
    if (!this.saving()) this.requestDialog()?.nativeElement.close();
  }

  validateQuote(form: HTMLFormElement): void {
    const input = new FormData(form);
    const origin = String(input.get('origen') ?? '').trim();
    const destination = String(input.get('destino') ?? '').trim();
    const same = origin.length >= 2 && origin.toLocaleLowerCase('es') === destination.toLocaleLowerCase('es');
    this.quoteValid.set(form.checkValidity() && !same);
    this.formError.set(same ? 'El origen y el destino deben ser distintos.' : '');
  }

  quotePaymentStatus(quote: Quote): string {
    if (quote.pagoSimulado?.estado === 'aprobado') {
      return `Pago completado · ${quote.pagoSimulado.referencia}`;
    }
    if (quote.pagoSimulado?.estado === 'rechazado') {
      return `Último intento no completado · ${quote.pagoSimulado.referencia}`;
    }
    return quote.aceptadaEn
      ? 'El cliente aceptó la cotización; pago pendiente.'
      : 'Esperando aceptación del cliente.';
  }

  readonly exporting = signal(false);

  /** Cotizaciones visibles en Excel, con título, filtro aplicado y fecha de generación. */
  async exportExcel(): Promise<void> {
    const rows = this.visible();
    if (this.client || !rows.length || this.exporting()) return;
    this.exporting.set(true);
    const day = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: '2-digit', month: '2-digit', year: 'numeric' });
    const payment = { aprobado: 'Pagado', rechazado: 'Pago rechazado' } as const;
    const status = this.filter();
    try {
      downloadFile(await tablaExcel({
        name: 'Cotizaciones',
        title: 'Cotizaciones',
        context: [['Generado', generadoEl()], ['Incluye', `${status ? plural[status] : 'Todas'} (${rows.length})`]],
        headers: ['Cliente', 'Origen', 'Destino', 'Tipo', 'Cantidad', 'Estado', 'Total (USD)', 'Pago', 'Solicitada'],
        rows: rows.map(item => [item.clienteNombre || 'Sin nombre', item.origen, item.destino,
          item.tipo.charAt(0).toLocaleUpperCase('es') + item.tipo.slice(1), item.cantidad,
          this.labels[item.estado], item.montoUSD ?? '', item.pagoSimulado ? payment[item.pagoSimulado.estado] : 'Sin intento',
          day.format(new Date(item.createdAt))]),
        filename: `naviport-cotizaciones-${fileDay()}.xlsx`,
      }));
    } finally {
      this.exporting.set(false);
    }
  }

  show(quote: Quote): void {
    this.decision.set(null);
    this.formError.set('');
    this.shownId.set(quote._id);
    this.detail()?.open();
  }

  hidden(): void {
    this.shownId.set('');
    this.decision.set(null);
  }

  /** «pendientes», «aprobadas»…, para el estado vacío de la lista. */
  plural(status: Status | ''): string {
    return status ? plural[status].toLocaleLowerCase('es') : '';
  }

  setFilter(value: string): void {
    this.filter.set(this.statuses.find(item => item === value) ?? '');
    this.decision.set(null);
  }

  startDecision(id: string, status: Decision): void {
    if (this.saving()) return;
    this.notice.set('');
    this.formError.set('');
    this.typed.set(0);
    this.decision.set({ id, status });
  }

  cancelDecision(): void {
    if (this.saving()) return;
    this.decision.set(null);
    this.formError.set('');
  }

  async submitQuote(form: HTMLFormElement): Promise<void> {
    if (!this.client || this.saving()) return;
    const input = new FormData(form);
    const origen = String(input.get('origen') ?? '').trim();
    const destino = String(input.get('destino') ?? '').trim();
    if (origen.length < 2 || destino.length < 2 || origen.toLocaleLowerCase('es') === destino.toLocaleLowerCase('es')) {
      this.formError.set('Ingresa un origen y un destino distintos, de al menos dos caracteres.');
      return;
    }
    const payload = { origen, destino, tipo: input.get('tipo'), cantidad: Number(input.get('cantidad')),
      detalle: String(input.get('detalle') ?? '').trim() };
    if (await this.save('cotizaciones', 'POST', payload)) {
      form.reset();
      this.requestDialog()?.nativeElement.close();
      this.quoteValid.set(false);
      this.filter.set('');
      this.notice.set('Solicitud enviada. Puedes seguir su estado aquí.');
    }
  }

  async acceptQuote(quote: Quote): Promise<void> {
    if (!this.client || this.saving()) return;
    this.error.set('');
    const ok = await this.save(`cotizaciones/${encodeURIComponent(quote._id)}/aceptar`, 'PATCH', {});
    if (ok) this.notice.set('Cotización aceptada. Verás el envío en tu cuenta en cuanto quede registrado.');
    else if (this.formError()) this.error.set(this.formError());
  }

  async submitDecision(form: HTMLFormElement): Promise<void> {
    const decision = this.decision();
    if (this.client || !decision || this.saving()) return;
    const input = new FormData(form);
    const mensaje = String(input.get('mensaje') ?? '').trim();
    if (!mensaje) {
      this.formError.set('Escribe un mensaje para el cliente.');
      return;
    }
    const payload = { estado: decision.status, mensaje,
      ...(decision.status === 'aprobada' ? { montoUSD: Number(input.get('monto')) } : {}) };
    if (await this.save('cotizaciones/' + encodeURIComponent(decision.id) + '/decision', 'PATCH', payload)) {
      this.detail()?.close();
      this.decision.set(null);
      this.filter.set(decision.status);
      this.notice.set(decision.status === 'aprobada' ? 'Cotización aprobada. El cliente ya puede ver el precio.' : 'Cotización rechazada. El cliente ya puede ver el motivo.');
    }
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    try {
      const response = await webRequest(this.client ? 'cotizaciones/mias' : 'cotizaciones', { token, signal });
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!Array.isArray(data)) throw new Error();
      if (!signal.aborted) this.quotes.set(data);
    } catch {
      if (!signal.aborted) this.error.set('No pudimos cargar las cotizaciones.');
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  protected async save(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<boolean> {
    const token = this.session.session()?.accessToken;
    if (!token) return false;
    this.saving.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const response = await webRequest(path, { token, method, body, signal: this.lifetime.signal });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => null);
        const message = isRecord(payload) ? payload['message'] : null;
        if (response.status === 409) {
          this.detail()?.close();
          this.decision.set(null);
          this.error.set('Otra sesión ya registró una decisión. Consulta el estado actualizado.');
          this.reload(true);
          return false;
        }
        throw new Error(typeof message === 'string' ? message : 'Revisa los datos e inténtalo de nuevo.');
      }
      if (this.lifetime.signal.aborted || this.session.session()?.accessToken !== token) return false;
      this.reload();
      return true;
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.formError.set(error instanceof Error ? error.message : 'No pudimos guardar el cambio.');
      return false;
    } finally {
      this.saving.set(false);
    }
  }
}
