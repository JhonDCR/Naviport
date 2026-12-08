import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { downloadFile } from '../ui/download-file';
import { quoteCsvCell } from './quote-share';

type Status = 'pendiente' | 'aprobada' | 'rechazada';
type Decision = Exclude<Status, 'pendiente'>;
interface Quote {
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
interface SimulatedReceipt {
  numero: string;
  fechaEmision: string;
  referenciaPago: string;
  montoUSD: number;
  aviso: string;
  cliente: string;
  origen: string;
  destino: string;
  tipo: string;
  cantidad: number;
  simulado: true;
}
const statusLabels: Record<Status, string> = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' };

@Component({
  selector: 'app-quotes-page',
  imports: [CurrencyPipe, DatePipe, RouterLink, WebSkeletonComponent],
  templateUrl: './quotes.page.html',
  styleUrl: './quotes.page.scss',
})
export class QuotesPage {
  private readonly session = inject(WebSessionService);
  private readonly lifetime = new AbortController();
  private readonly reloadRequest = signal(0);
  private preserveErrorOnNextReload = false;
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly requestDialog = viewChild<ElementRef<HTMLDialogElement>>('requestDialog');
  private readonly receiptDialog = viewChild<ElementRef<HTMLDialogElement>>('receiptDialog');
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
  readonly copiedText = signal('');
  readonly filter = signal<Status | ''>(this.client ? '' : 'pendiente');
  readonly decision = signal<{ id: string; status: Decision } | null>(null);
  readonly receipt = signal<SimulatedReceipt | null>(null);
  readonly receiptLoading = signal(false);
  readonly receiptError = signal('');
  readonly quoteValid = signal(false);
  readonly labels = statusLabels;
  readonly statuses = ['pendiente', 'aprobada', 'rechazada'] as const;
  readonly visible = computed(() => this.quotes().filter(item => this.selectedId()
    ? item._id === this.selectedId() : !this.filter() || item.estado === this.filter()));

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

  async copyQuote(quote: Quote): Promise<void> {
    const amount = quote.montoUSD === undefined ? '' : new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' }).format(quote.montoUSD);
    const text = [
      'NaviPort · ' + this.labels[quote.estado],
      quote.origen + ' → ' + quote.destino,
      `${quote.cantidad} · Tipo ${quote.tipo}`,
      amount, quote.mensaje,
    ].filter(Boolean).join('\n');
    this.copiedText.set('');
    try {
      await navigator.clipboard.writeText(text);
      if (!this.lifetime.signal.aborted) this.notice.set('Resumen copiado.');
    } catch {
      if (!this.lifetime.signal.aborted) this.copiedText.set(text);
    }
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

  exportCsv(): void {
    const rows = this.visible();
    if (this.client || !rows.length) return;
    const fields = [['Cliente', 'Origen', 'Destino', 'Tipo', 'Cantidad', 'Estado', 'Total USD', 'Estado de pago', 'Fecha de solicitud'],
      ...rows.map(item => [item.clienteNombre ?? '', item.origen, item.destino, item.tipo, item.cantidad,
        this.labels[item.estado], item.montoUSD ?? '', item.pagoSimulado?.estado ?? 'sin intento', item.createdAt])];
    const csv = fields.map(row => row.map(quoteCsvCell).join(',')).join('\r\n');
    downloadFile({ blob: new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), filename: 'naviport-cotizaciones.csv' });
  }

  setFilter(value: string): void {
    this.filter.set(this.statuses.find(item => item === value) ?? '');
    this.decision.set(null);
  }

  startDecision(id: string, status: Decision): void {
    if (this.saving()) return;
    this.notice.set('');
    this.formError.set('');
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
    if (ok) this.notice.set('Cotización aceptada. Ahora puedes simular el pago.');
    else if (this.formError()) this.error.set(this.formError());
  }

  async simulatePayment(quote: Quote, resultado: 'aprobado' | 'rechazado'): Promise<void> {
    if (!this.client || this.saving()) return;
    this.error.set('');
    const ok = await this.save(`cotizaciones/${encodeURIComponent(quote._id)}/pago-simulado`, 'POST', { resultado });
    if (ok) {
      this.notice.set(
        resultado === 'aprobado'
          ? 'Pago aprobado. Ya puedes consultar tu comprobante de operación.'
          : 'Se registró un intento de pago rechazado. Puedes intentarlo de nuevo.',
      );
    } else if (this.formError()) {
      this.error.set(this.formError());
    }
  }

  async openReceipt(quote: Quote): Promise<void> {
    const token = this.session.session()?.accessToken;
    if (!this.client || !token || this.receiptLoading()) return;
    this.receipt.set(null);
    this.receiptError.set('');
    this.receiptLoading.set(true);
    this.receiptDialog()?.nativeElement.showModal();
    try {
      const response = await webRequest(`cotizaciones/${encodeURIComponent(quote._id)}/comprobante-simulado`, {
        token,
        signal: this.lifetime.signal,
      });
      if (!response.ok) throw new Error('No se pudo obtener el comprobante de pago.');
      const data = await readWebData(response);
      if (!isRecord(data) || typeof data['numero'] !== 'string') throw new Error('Comprobante no válido.');
      this.receipt.set(data as unknown as SimulatedReceipt);
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.receiptError.set(err instanceof Error ? err.message : 'No se pudo obtener el comprobante.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.receiptLoading.set(false);
    }
  }

  closeReceipt(): void {
    this.receiptDialog()?.nativeElement.close();
  }

  downloadReceipt(): void {
    const data = this.receipt();
    if (!data) return;
    const lines = [
      'NAVIPORT — COMPROBANTE DE PAGO DE COTIZACIÓN',
      `Número: ${data.numero}`,
      `Referencia de pago: ${data.referenciaPago}`,
      `Fecha de emisión: ${data.fechaEmision}`,
      `Cliente: ${data.cliente}`,
      `Ruta: ${data.origen} -> ${data.destino}`,
      `Contenedor: ${data.cantidad} x Tipo ${data.tipo}`,
      `Monto USD: ${data.montoUSD.toFixed(2)}`,
      '',
      `Aviso: ${data.aviso}`,
    ];
    downloadFile({
      blob: new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
      filename: `${data.numero}.txt`,
    });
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
      this.decision.set(null);
      this.filter.set(decision.status);
      this.notice.set('Decisión registrada y aviso programado para el cliente.');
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

  private async save(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<boolean> {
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
