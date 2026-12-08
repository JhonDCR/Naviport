import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowBack, calendarOutline, documentTextOutline } from 'ionicons/icons';
import { WebSessionService } from '../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../shared/api/web-api';
import { downloadFile } from '../shared/ui/download-file';
import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { arrivalCalendar } from './arrival-calendar';
import { shipmentDate, shipmentRoute, shipmentState, type EnvioWeb, type Viaje } from './mis-envios.component';

export interface DetalleEnvio extends Omit<EnvioWeb, 'viaje'> {
  pesoToneladas: number;
  viaje: (Viaje & { fechas?: { llegadaEstimada?: string; llegadaReal?: string } }) | null;
  numeroPrecinto: string | null;
  eventos: { estado: string; fecha: string; ubicacion: string; descripcion: string | null; completado: boolean }[];
}

interface ManifiestoBL {
  numeroDocumento: string;
  fechaEmision: string;
  partidaArancelaria: string;
  estadoAduana: string;
  consignatario: {
    nombre: string;
    empresa: string;
    ruc: string;
    direccionLegal: string;
  };
  contenedor: {
    codigo: string;
    tipo: string;
    pesoToneladas: number;
    numeroPrecinto: string;
    valorFleteUSD: number;
  };
  embarque: {
    codigo?: string;
    buque?: string;
    origen?: string;
    destino?: string;
  } | null;
  eventos: { estado: string; fecha: string; ubicacion: string; completado?: boolean }[];
}

@Component({
  selector: 'app-detalle-envio',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, IonIcon, RouterLink, WebSkeletonComponent],
  templateUrl: './detalle-envio.component.html',
  styleUrl: './detalle-envio.component.scss',
})
export class DetalleEnvioComponent {
  private readonly sessions = inject(WebSessionService);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();
  private readonly manifestDialog = viewChild<ElementRef<HTMLDialogElement>>('manifestDialog');

  readonly load = input.required<DetalleEnvio>();
  readonly icons = { arrowBack, calendarOutline, documentTextOutline };
  readonly route = shipmentRoute;
  readonly status = shipmentState;
  readonly manifest = signal<ManifiestoBL | null>(null);
  readonly manifestLoading = signal(false);
  readonly manifestError = signal('');

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());
  }

  readonly arrival = computed(() => {
    const dates = this.load().viaje?.fechas;
    const real = shipmentDate(dates?.llegadaReal);
    return {
      label: real === null ? 'Llegada estimada' : 'Llegada real',
      date: real ?? shipmentDate(dates?.llegadaEstimada),
    };
  });
  readonly timeline = computed(() => (this.load().eventos ?? []).map((event) => ({
    ...event,
    name: event.estado.replaceAll('_', ' '),
    date: shipmentDate(event.fecha),
  })).sort((a, b) => (b.date ?? 0) - (a.date ?? 0)));
  readonly latest = computed(() => this.timeline().find((event) => event.completado));
  readonly calendarEta = computed(() => {
    const voyage = this.load().viaje;
    if (!voyage || voyage.estado === 'finalizado' || shipmentDate(voyage.fechas?.llegadaReal) !== null) return null;
    return this.arrival().date;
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
    this.manifestDialog()?.nativeElement.showModal();

    try {
      const response = await webRequest(`cargas/${encodeURIComponent(this.load().id)}/manifiesto`, {
        token,
        signal: this.lifetime.signal,
      });
      if (!response.ok) throw new Error('No se pudo consultar el manifiesto aduanero.');
      const data = await readWebData(response);
      if (!isRecord(data) || typeof data['numeroDocumento'] !== 'string') {
        throw new Error('Manifiesto aduanero no válido.');
      }
      this.manifest.set(data as unknown as ManifiestoBL);
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.manifestError.set(err instanceof Error ? err.message : 'No se pudo cargar el manifiesto aduanero.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.manifestLoading.set(false);
    }
  }

  closeManifest(): void {
    this.manifestDialog()?.nativeElement.close();
  }

  downloadManifest(): void {
    const bl = this.manifest();
    if (!bl) return;
    const lines = [
      'NAVIPORT TRACKING — MANIFIESTO ADUANERO (BILL OF LADING)',
      `Documento: ${bl.numeroDocumento}`,
      `Fecha emisión: ${bl.fechaEmision}`,
      `Partida arancelaria: ${bl.partidaArancelaria}`,
      `Estado aduana: ${bl.estadoAduana}`,
      '',
      'CONSIGNATARIO',
      `Nombre: ${bl.consignatario.nombre}`,
      `Empresa: ${bl.consignatario.empresa}`,
      `RUC: ${bl.consignatario.ruc}`,
      `Dirección: ${bl.consignatario.direccionLegal}`,
      '',
      'CONTENEDOR',
      `Código: ${bl.contenedor.codigo}`,
      `Tipo: ${bl.contenedor.tipo}`,
      `Peso: ${bl.contenedor.pesoToneladas} t`,
      `Precinto: ${bl.contenedor.numeroPrecinto}`,
      `Valor flete USD: ${bl.contenedor.valorFleteUSD}`,
      '',
      'EMBARQUE',
      `Viaje: ${bl.embarque?.codigo ?? 'N/A'}`,
      `Buque: ${bl.embarque?.buque ?? 'N/A'}`,
      `Origen: ${bl.embarque?.origen ?? 'N/A'}`,
      `Destino: ${bl.embarque?.destino ?? 'N/A'}`,
      '',
      'HISTORIAL DE EVENTOS',
      ...(bl.eventos ?? []).map(
        (ev, idx) => `${idx + 1}. [${ev.completado === false ? 'PENDIENTE' : 'OK'}] ${ev.estado} — ${ev.ubicacion} (${ev.fecha})`,
      ),
    ];
    downloadFile({
      blob: new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
      filename: `${bl.numeroDocumento}.txt`,
    });
  }
}
