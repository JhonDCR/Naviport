import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, output, signal, viewChild } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { isManifiesto, manifiestoTexto, type ManifiestoBL } from '../documentos/manifiesto';
import { manifiestoPdf } from '../documentos/manifiesto-pdf';
import { ActionButtonComponent } from '../ui/action-button.component';
import { downloadFile } from '../ui/download-file';
import { formatDateTime, formatMoney, formatTonnes, fromDateTimeInput, toDateTimeInput } from '../ui/format';
import { PanelDetalleComponent } from '../ui/panel-detalle.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { ViajeMapaComponent } from '../viajes/viaje-mapa.component';
import { clienteNombre, estadoAduana, viajeTexto, type Carga, type EventoCarga } from './carga';

type View = 'datos' | 'eventos' | 'manifiesto';
type EventForm = Required<EventoCarga>;

const emptyEvent: EventForm = { estado: '', ubicacion: '', descripcion: '', fecha: '', completado: true };

/** Panel lateral de una carga: datos, historial de eventos y manifiesto de aduana. */
@Component({
  selector: 'app-carga-detalle',
  imports: [ActionButtonComponent, PanelDetalleComponent, ViajeMapaComponent, WebSkeletonComponent],
  templateUrl: './carga-detalle.component.html',
  styleUrl: './carga-detalle.component.scss',
})
export class CargaDetalleComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  private readonly injector = inject(Injector);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  private readonly eventFormElement = viewChild<ElementRef<HTMLFormElement>>('eventFormElement');
  readonly updated = output<Carga>();

  readonly tabs: readonly { value: View; label: string }[] = [
    { value: 'datos', label: 'Datos' }, { value: 'eventos', label: 'Historial' }, { value: 'manifiesto', label: 'Manifiesto' },
  ];
  readonly viajeTexto = viajeTexto;
  readonly clienteNombre = clienteNombre;
  readonly estadoAduana = estadoAduana;
  readonly tonnes = formatTonnes;
  readonly money = formatMoney;
  readonly dateTime = formatDateTime;

  readonly carga = signal<Carga | null>(null);
  readonly trip = computed(() => { const viaje = this.carga()?.viajeId; return isRecord(viaje) ? viaje : null; });
  readonly view = signal<View>('datos');
  readonly busy = signal(false);
  readonly error = signal('');
  /** Formulario abierto, o `null`; `eventIndex` es el evento que se edita (`null` al agregar). */
  readonly eventForm = signal<EventForm | null>(null);
  readonly eventIndex = signal<number | null>(null);
  readonly manifest = signal<ManifiestoBL | null>(null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(carga: Carga): void {
    this.carga.set(carga);
    this.manifest.set(null);
    this.show('datos');
    this.panel().open();
  }

  show(view: View): void {
    this.view.set(view);
    this.error.set('');
    this.eventForm.set(null);
    if (view === 'manifiesto' && !this.manifest()) void this.loadManifest();
  }

  newEvent(): void {
    this.eventIndex.set(null);
    this.eventForm.set(emptyEvent);
    this.revealForm();
  }

  editEvent(index: number, event: EventoCarga): void {
    this.eventIndex.set(index);
    this.eventForm.set({ ...emptyEvent, ...event, fecha: toDateTimeInput(event.fecha), completado: event.completado !== false });
    this.revealForm();
  }

  setEvent<K extends keyof EventForm>(key: K, value: EventForm[K]): void {
    this.eventForm.update(form => form && { ...form, [key]: value });
    this.error.set('');
  }

  async saveEvent(): Promise<void> {
    const carga = this.carga();
    const form = this.eventForm();
    if (!carga || !form || this.busy()) return;
    const [estado, ubicacion, descripcion] = [form.estado.trim(), form.ubicacion.trim(), form.descripcion.trim()];
    if (estado.length < 3 || ubicacion.length < 2) {
      this.error.set('Escribe el evento (mínimo 3 caracteres) y su ubicación.');
      return;
    }
    const fecha = form.fecha ? fromDateTimeInput(form.fecha) : null;
    const index = this.eventIndex();
    const path = `cargas/${encodeURIComponent(carga._id)}/eventos`;
    await this.run('No pudimos guardar el evento.', async () => {
      const data = await this.api.call(index === null ? path : `${path}/${index}`, {
        method: index === null ? 'POST' : 'PATCH',
        body: { estado, ubicacion, completado: form.completado, ...(descripcion && { descripcion }), ...(fecha && { fecha }) },
        signal: this.lifetime.signal,
      });
      const events = isRecord(data) ? data['historialEventos'] ?? data['eventos'] : null;
      const next = { ...carga, historialEventos: Array.isArray(events) ? events as EventoCarga[] : carga.historialEventos };
      this.carga.set(next);
      this.eventForm.set(null);
      this.updated.emit(next);
    });
  }

  downloadText(manifest: ManifiestoBL): void {
    downloadFile(manifiestoTexto(manifest));
  }

  downloadPdf(manifest: ManifiestoBL): Promise<void> {
    return this.run('No pudimos generar el PDF.', async () => downloadFile(await manifiestoPdf(manifest)));
  }

  /** El formulario va bajo el historial: se lleva a la vista y recibe el foco, aunque la lista sea larga. */
  private revealForm(): void {
    afterNextRender(() => {
      const form = this.eventFormElement()?.nativeElement;
      form?.scrollIntoView({ block: 'end' });
      form?.querySelector('input')?.focus({ preventScroll: true });
    }, { injector: this.injector });
  }

  private async loadManifest(): Promise<void> {
    const carga = this.carga();
    if (!carga) return;
    try {
      const data = await this.api.call(`cargas/${encodeURIComponent(carga._id)}/manifiesto`, { signal: this.lifetime.signal });
      if (this.carga()?._id !== carga._id) return;
      if (isManifiesto(data)) this.manifest.set(data);
      else throw new Error('Manifiesto no válido');
    } catch {
      if (!this.lifetime.signal.aborted && this.carga()?._id === carga._id && this.view() === 'manifiesto') this.error.set('No pudimos consultar el manifiesto.');
    }
  }

  private async run(failure: string, action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await action();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : failure);
    } finally {
      this.busy.set(false);
    }
  }
}
