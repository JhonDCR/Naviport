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
import { arrivalNote, capital, portCity, shipmentDate, shipmentPhoto, shipmentProgress, shipmentRoute, shipmentState, shipmentTone } from './envio';
import type { TonoRuta } from '../referencia/globo-ruta';
import { GloboEnvioComponent, hayGlobo } from './globo-envio.component';
import { HistorialEnvioComponent, llegadaDe, type DetalleEnvio } from './historial-envio.component';
import { RutaEnvioComponent } from './ruta-envio.component';
import { aduana } from '../shared/cargas/carga';
import { PanelDetalleComponent } from '../shared/ui/panel-detalle.component';
import { formatTonnes } from '../shared/ui/format';

const lines: Record<string, TonoRuta> = { programado: 'gris', en_ruta: 'azul', retrasado: 'rojo', finalizado: 'verde' };

/** Página de un envío: dónde va, cuánto falta, qué pasó y sus documentos. */
@Component({
  selector: 'app-detalle-envio',
  imports: [GloboEnvioComponent, HistorialEnvioComponent, IonIcon, PanelDetalleComponent, RouterLink, RutaEnvioComponent, WebSkeletonComponent],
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
  readonly capital = capital;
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

  readonly arrival = computed(() => llegadaDe(this.load()));
  readonly note = computed(() => arrivalNote(this.arrival(), this.load().viaje?.estado ?? ''));
  readonly progress = computed(() => {
    const voyage = this.load().viaje;
    return shipmentProgress(voyage, shipmentDate(voyage?.fechas?.salida), this.arrival());
  });
  /** Puertos del globo; sin una ruta conocida entre ellos no se dibuja. */
  readonly globe = computed(() => {
    const voyage = this.load().viaje;
    if (!voyage) return null;
    const port = (name: string, point?: [number, number] | null) => ({ ciudad: portCity(name) ?? '', detalle: name, punto: point });
    const [origin, destination] = [port(voyage.origen, voyage.origenPunto), port(voyage.destino, voyage.destinoPunto)];
    return hayGlobo(origin, destination) ? { origin, destination } : null;
  });
  /** Línea del globo: azul en ruta, roja con retraso, verde entregado y sin recorrer si aún no zarpa. */
  readonly line = computed(() => lines[this.load().viaje?.estado ?? ''] ?? 'azul');
  /** Lo que se lee junto al globo. */
  readonly moment = computed(() => {
    const progress = this.progress();
    switch (this.load().viaje?.estado) {
      case 'programado': return 'Aún no zarpa';
      case 'finalizado': return 'Viaje completado';
      case 'retrasado': return 'Con retraso: esperamos la nueva fecha';
      default: if (this.arrival() !== null && this.arrival()! < Date.now()) return 'Llegada por confirmar';
        return progress === null ? '' : `${Math.round(progress * 100)} % del viaje`;
    }
  });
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
