import { Component, DestroyRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { calendarOutline, chevronForward, documentTextOutline, downloadOutline, headsetOutline } from 'ionicons/icons';
import { WebSessionService } from '../acceso/web-session.service';
import { readWebData, webRequest } from '../shared/api/web-api';
import { isManifiesto, type ManifiestoBL } from '../shared/documentos/manifiesto';
import { manifiestoPdf } from '../shared/documentos/manifiesto-pdf';
import { downloadFile } from '../shared/ui/download-file';
import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { arrivalCalendar } from './arrival-calendar';
import { siguientePaso } from '../../shared/siguiente-paso';
import { arrivalNote, dayLabel, portCity, shipmentDate, shipmentPhoto, shipmentRoute, shipmentState, shipmentTone, timeLabel, type EnvioWeb, type Viaje } from './envio';
import { RutaEnvioComponent } from './ruta-envio.component';
import { aduana } from '../shared/cargas/carga';
import { PanelDetalleComponent } from '../shared/ui/panel-detalle.component';
import { formatTonnes } from '../shared/ui/format';

export interface DetalleEnvio extends Omit<EnvioWeb, 'viaje'> {
  pesoToneladas: number;
  viaje: (Viaje & { fechas?: { salida?: string; llegadaEstimada?: string; llegadaReal?: string } }) | null;
  numeroPrecinto: string | null;
  eventos: { estado: string; fecha: string; ubicacion: string; descripcion: string | null; completado: boolean }[];
}

/** Cuántos movimientos se ven antes de «Ver todos». */
const shortHistory = 5;

/** Qué se sabe de un movimiento: su hora si ocurrió, o si sigue previsto o su fecha pasó sin confirmarse. */
function eventMark(done: boolean, date: number | null): string {
  if (date === null) return '';
  if (done) return timeLabel(date);
  return date < Date.now() ? 'Sin confirmar' : 'Previsto';
}

@Component({
  selector: 'app-detalle-envio',
  imports: [IonIcon, PanelDetalleComponent, RouterLink, RutaEnvioComponent, WebSkeletonComponent],
  templateUrl: './detalle-envio.component.html',
  styleUrl: './detalle-envio.component.scss',
})
export class DetalleEnvioComponent {
  readonly tonnes = formatTonnes;
  private readonly sessions = inject(WebSessionService);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly panel = viewChild.required(PanelDetalleComponent);

  readonly load = input.required<DetalleEnvio>();
  readonly icons = { calendarOutline, chevronForward, documentTextOutline, downloadOutline, headsetOutline };
  readonly status = shipmentState;
  readonly tone = shipmentTone;
  readonly photo = shipmentPhoto;
  readonly route = shipmentRoute;
  readonly day = dayLabel;
  readonly manifest = signal<ManifiestoBL | null>(null);
  readonly manifestLoading = signal(false);
  readonly manifestError = signal('');
  readonly pdfBusy = signal(false);
  /** Aduana del manifiesto con la etiqueta y el color que ven Administración y Gerencia. */
  readonly customs = computed(() => {
    const state = this.manifest()?.estadoAduana;
    if (!state) return null;
    return { ...(Object.entries(aduana).find(([key]) => key === state)?.[1] ?? { label: state, tone: 'neutral' }) };
  });

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());
  }

  readonly arrival = computed(() => {
    const dates = this.load().viaje?.fechas;
    return shipmentDate(dates?.llegadaReal) ?? shipmentDate(dates?.llegadaEstimada);
  });
  readonly note = computed(() => arrivalNote(this.arrival(), this.load().viaje?.estado ?? ''));
  readonly timeline = computed(() => (this.load().eventos ?? []).map((event) => ({
    ...event,
    name: event.estado.replaceAll('_', ' '),
    date: shipmentDate(event.fecha),
    mark: eventMark(event.completado, shipmentDate(event.fecha)),
  })).sort((a, b) => (b.date ?? 0) - (a.date ?? 0)));
  readonly allEvents = signal(false);
  readonly events = computed(() => this.allEvents() ? this.timeline() : this.timeline().slice(0, shortHistory));
  readonly done = computed(() => this.timeline().filter(event => event.completado).length);
  /** Lo que falta cuando el historial solo trae movimientos ya hechos: el zarpe o el arribo, con su fecha prevista. */
  readonly nextStep = computed(() => {
    const voyage = this.load().viaje;
    if (!voyage || voyage.id === null || this.timeline().some(event => !event.completado)) return null;
    const step = siguientePaso({
      estado: voyage.estado, origen: portCity(voyage.origen), destino: portCity(voyage.destino),
      salida: shipmentDate(voyage.fechas?.salida), llegada: this.arrival(),
    });
    if (!step) return null;
    return { ...step, late: voyage.estado === 'retrasado', iso: step.fecha === null ? null : new Date(step.fecha).toISOString(),
      mark: step.fecha === null ? '' : step.fecha < Date.now() ? 'Sin confirmar' : 'Previsto' };
  });
  readonly steps = computed(() => this.timeline().length + (this.nextStep() ? 1 : 0));
  readonly latest = computed(() => this.timeline().find((event) => event.completado));
  /** Fecha para el calendario: solo si el envío aún no llega y la fecha no ha pasado. */
  readonly calendarEta = computed(() => {
    const voyage = this.load().viaje;
    if (!voyage || voyage.estado === 'finalizado' || shipmentDate(voyage.fechas?.llegadaReal) !== null) return null;
    const eta = this.arrival();
    return eta !== null && eta > Date.now() ? eta : null;
  });

  downloadArrival(): void {
    const eta = this.calendarEta();
    if (eta === null) return;
    const shipment = this.load();
    downloadFile(arrivalCalendar({ id: shipment.id, code: shipment.codigoContenedor, destination: shipment.viaje?.destino }, eta));
  }

  async openManifest(): Promise<void> {
    const token = this.sessions.session()?.accessToken;
    if (!token || this.manifestLoading()) return;

    this.manifest.set(null);
    this.manifestError.set('');
    this.manifestLoading.set(true);
    this.panel().open();

    try {
      const response = await webRequest(`cargas/${encodeURIComponent(this.load().id)}/manifiesto`, {
        token,
        signal: this.lifetime.signal,
      });
      if (!response.ok) throw new Error('No pudimos consultar el manifiesto aduanero.');
      const data = await readWebData(response);
      if (!isManifiesto(data)) throw new Error('Manifiesto aduanero no válido.');
      this.manifest.set(data);
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.manifestError.set(err instanceof Error ? err.message : 'No pudimos cargar el manifiesto aduanero.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.manifestLoading.set(false);
    }
  }

  async downloadManifestPdf(): Promise<void> {
    const manifest = this.manifest();
    if (!manifest || this.pdfBusy()) return;
    this.pdfBusy.set(true);
    try {
      const file = await manifiestoPdf(manifest);
      if (!this.lifetime.signal.aborted) downloadFile(file);
    } catch {
      this.manifestError.set('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.pdfBusy.set(false);
    }
  }
}
