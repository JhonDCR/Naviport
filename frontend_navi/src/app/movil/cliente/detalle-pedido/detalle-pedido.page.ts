import { DecimalPipe } from '@angular/common';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonIcon,
  IonToast,
} from '@ionic/angular';
import { MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { PdfExportService } from '../../../core/native/pdf-export.service';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { rutaDeReferencia } from '../../../shared/geo/rutas-maritimas';
import { RutaMapaComponent } from './ruta-mapa.component';
import { EsDemoPipe, SinDemoPipe } from '../../demo.pipe';

@Component({
  selector: 'app-detalle-pedido',
  templateUrl: './detalle-pedido.page.html',
  styleUrls: ['./detalle-pedido.page.scss'],
  imports: [AyudaComponent, DecimalPipe, IonBadge, IonIcon, IonToast, RutaMapaComponent, EsDemoPipe, SinDemoPipe],
})
export class DetallePedidoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly pdfExport = inject(PdfExportService);

  readonly id = input<string>('');
  readonly statusInfo = SHIPMENT_STATUS_INFO;
  readonly toastOpen = signal(false);
  readonly toastMessage = signal('');
  readonly shipment = signal<MobileShipment | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** 400/403/404: el código no existe o no es de esta cuenta; reintentar no ayuda. */
  readonly noDisponible = signal(false);
  readonly creatingManifest = signal(false);
  /** Ruta marítima real para las rutas conocidas (Shanghái, Miami ↔ Guayaquil); si no, se muestra la ilustración. */
  readonly route = computed(() => {
    const shipment = this.shipment();
    return shipment ? rutaDeReferencia(shipment.originCity, shipment.destinationCity)?.puntos ?? null : null;
  });
  readonly mapUnavailable = signal(false);
  private requestSequence = 0;

  constructor() {
    effect(() => {
      void this.loadShipment(this.id());
    });
  }

  async loadShipment(id: string): Promise<void> {
    const requestId = ++this.requestSequence;
    if (!id.trim()) {
      this.shipment.set(null);
      this.loading.set(false);
      this.errorMessage.set('No se especificó un código de embarque.');
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.noDisponible.set(false);
    try {
      const details = await this.api.get<ApiShipment>(`/cargas/${encodeURIComponent(id)}`);
      if (requestId !== this.requestSequence) return;
      this.shipment.set(mapApiShipment(details));
    } catch (error) {
      if (requestId !== this.requestSequence) return;
      this.shipment.set(null);
      const status = error instanceof NaviportApiError ? error.status : 0;
      this.noDisponible.set([400, 403, 404].includes(status));
      this.errorMessage.set(
        status === 401
          ? 'Tu sesión caducó. Inicia sesión para consultar el detalle.'
          : this.noDisponible()
            ? 'El código no existe o no pertenece a tu cuenta.'
            : 'No se pudo cargar este embarque. Comprueba tu conexión e inténtalo de nuevo.',
      );
    } finally {
      if (requestId === this.requestSequence) this.loading.set(false);
    }
  }

  verEnvios(): void {
    void this.router.navigateByUrl('/cliente/seguimiento');
  }

  goBack(): void {
    const returnUrl = history.state?.['returnUrl'];
    const safeReturnUrl =
      typeof returnUrl === 'string' &&
      returnUrl.startsWith('/cliente/') &&
      !returnUrl.startsWith('/cliente/detalle')
        ? returnUrl
        : '/cliente/inicio';
    void this.router.navigateByUrl(safeReturnUrl);
  }

  async downloadManifest(): Promise<void> {
    if (!this.shipment()) return;
    this.creatingManifest.set(true);
    try {
      const manifest = await this.api.get<{
        numeroDocumento: string;
        fechaEmision: string;
        partidaArancelaria: string;
        estadoAduana: string;
        consignatario: { nombre: string; empresa: string; ruc: string; direccionLegal: string };
        contenedor: {
          codigo: string;
          tipo: string;
          pesoToneladas: number;
          numeroPrecinto: string;
          valorFleteUSD: number;
        };
        embarque: { codigo?: string; buque?: string; origen?: string; destino?: string } | null;
        eventos: Array<{ estado: string; ubicacion: string; fecha: string | Date }>;
      }>(`/cargas/${encodeURIComponent(this.id())}/manifiesto`);
      await this.downloadManifestPdf(manifest);
      this.toastMessage.set(`Manifiesto ${manifest.numeroDocumento} descargado.`);
    } catch (error) {
      this.toastMessage.set(
        error instanceof Error ? error.message : 'No se pudo generar el manifiesto.',
      );
    } finally {
      this.creatingManifest.set(false);
      this.toastOpen.set(true);
    }
  }

  private async downloadManifestPdf(manifest: {
    numeroDocumento: string;
    fechaEmision: string;
    partidaArancelaria: string;
    estadoAduana: string;
    consignatario: { nombre: string; empresa: string; ruc: string; direccionLegal: string };
    contenedor: {
      codigo: string;
      tipo: string;
      pesoToneladas: number;
      numeroPrecinto: string;
      valorFleteUSD: number;
    };
    embarque: { codigo?: string; buque?: string; origen?: string; destino?: string } | null;
    eventos: Array<{ estado: string; ubicacion: string; fecha: string | Date }>;
  }): Promise<void> {
    const [pdfMakeModule, { default: virtualFileSystem }] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/vfs_fonts'),
    ]);
    const pdfMake = ('default' in pdfMakeModule
      ? pdfMakeModule.default
      : pdfMakeModule) as typeof import('pdfmake/build/pdfmake');
    pdfMake.addVirtualFileSystem(virtualFileSystem);

    const content: Content[] = [
      { text: 'NaviPort · Manifiesto aduanero', style: 'header' },
      { text: `Documento: ${manifest.numeroDocumento}`, margin: [0, 0, 0, 4] },
      { text: `Emisión: ${new Date(manifest.fechaEmision).toLocaleDateString('es-EC')}` },
      { text: `Estado aduanero: ${manifest.estadoAduana}`, margin: [0, 0, 0, 14] },
      { text: 'Consignatario', style: 'section' },
      `${manifest.consignatario.empresa} · ${manifest.consignatario.nombre}`,
      `RUC: ${manifest.consignatario.ruc}`,
      manifest.consignatario.direccionLegal,
      { text: 'Contenedor', style: 'section' },
      `Código: ${manifest.contenedor.codigo}`,
      `Tipo: ${manifest.contenedor.tipo} · Peso: ${manifest.contenedor.pesoToneladas} t`,
      `Precinto: ${manifest.contenedor.numeroPrecinto}`,
      `Flete: USD ${manifest.contenedor.valorFleteUSD}`,
      { text: 'Embarque', style: 'section' },
      `Viaje: ${manifest.embarque?.codigo ?? 'N/D'} · Buque: ${manifest.embarque?.buque ?? 'N/D'}`,
      `Ruta: ${manifest.embarque?.origen ?? 'N/D'} → ${manifest.embarque?.destino ?? 'N/D'}`,
      { text: 'Historial de eventos', style: 'section' },
      {
        ul: manifest.eventos.map((event) =>
          `${new Date(event.fecha).toLocaleDateString('es-EC')} · ${event.estado} · ${event.ubicacion}`,
        ),
      },
    ];
    const pdfDocument: TDocumentDefinitions = {
      content,
      defaultStyle: { fontSize: 10, color: '#253247' },
      styles: {
        header: { fontSize: 20, bold: true, color: '#005cff', margin: [0, 0, 0, 12] },
        section: { fontSize: 13, bold: true, margin: [0, 16, 0, 6] },
      },
    };
    const blob = await pdfMake.createPdf(pdfDocument).getBlob();
    await this.pdfExport.savePdf(
      blob,
      `${manifest.numeroDocumento}.pdf`,
      `Manifiesto ${manifest.numeroDocumento}`,
    );
  }
}
