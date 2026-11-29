import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';

type Status = 'pendiente' | 'aprobada' | 'rechazada';
type Decision = Exclude<Status, 'pendiente'>;
interface Quote {
  _id: string;
  clienteNombre?: string;
  origen: string;
  destino: string;
  tipo: string;
  cantidad: number;
  detalle?: string;
  estado: Status;
  mensaje?: string;
  montoUSD?: number;
  createdAt: string;
  decididoEn?: string;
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
  readonly client = inject(ActivatedRoute).snapshot.data['quoteRole'] === 'cliente';
  readonly quotes = signal<Quote[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly formError = signal('');
  readonly notice = signal('');
  readonly filter = signal<Status | ''>(this.client ? '' : 'pendiente');
  readonly decision = signal<{ id: string; status: Decision } | null>(null);
  readonly labels = statusLabels;
  readonly statuses = ['pendiente', 'aprobada', 'rechazada'] as const;
  readonly visible = computed(() => this.quotes().filter(item => !this.filter() || item.estado === this.filter()));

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
      const request = new AbortController();
      this.loading.set(true);
      this.error.set('');
      void this.load(account.accessToken, request.signal);
      onCleanup(() => request.abort());
    });
  }

  reload(): void { this.reloadRequest.update(value => value + 1); }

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
      this.filter.set('');
      this.notice.set('Solicitud enviada. Puedes seguir su estado aquí.');
    }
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
          this.reload();
          this.error.set('Otra sesión ya registró una decisión. Consulta el estado actualizado.');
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
