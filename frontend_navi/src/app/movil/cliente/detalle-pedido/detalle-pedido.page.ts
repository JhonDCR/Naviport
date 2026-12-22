import { DecimalPipe } from '@angular/common';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonIcon,
  IonToast,
} from '@ionic/angular';
import { MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { PdfExportService } from '../../../core/native/pdf-export.service';
import { ESTADO_CLASE, routeText, titularLlegada } from '../envio-textos';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import { cargarLogo, renderPdf } from '../../../shared/documentos/documento-pdf';
import { type ManifiestoCarga, manifiestoPdf } from '../../../shared/documentos/manifiesto-pdf';
import { rutaDeReferencia } from '../../../shared/geo/rutas-maritimas';
import { RutaMapaComponent } from './ruta-mapa.component';
import { EsDemoPipe, SinDemoPipe } from '../../demo.pipe';

@Component({
  selector: 'app-detalle-pedido',
  templateUrl: './detalle-pedido.page.html',
  styleUrls: ['./detalle-pedido.page.scss'],
  imports: [AyudaComponent, DecimalPipe, IonIcon, IonToast, RutaMapaComponent, EsDemoPipe, SinDemoPipe],
})
export class DetallePedidoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly pdfExport = inject(PdfExportService);

  readonly id = input<string>('');
  readonly statusInfo = SHIPMENT_STATUS_INFO;
  readonly estadoClase = ESTADO_CLASE;
  readonly titularLlegada = titularLlegada;
  readonly routeText = routeText;
  readonly toastOpen = signal(false);
  readonly toastMessage = signal('');
  readonly shipment = signal<MobileShipment | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** 400/403/404: el código no existe o no es de esta cuenta; reintentar no ayuda. */
  readonly noDisponible = signal(false);
  readonly creatingManifest = signal(false);
  /** Ruta marítima real para las rutas conocidas (Shanghái, Miami ↔ Guayaquil); si no, no hay mapa. */
  readonly route = computed(() => {
    const shipment = this.shipment();
    return shipment ? rutaDeReferencia(shipment.originCity, shipment.destinationCity)?.puntos ?? null : null;
  });
  readonly mapUnavailable = signal(false);
  /** Los pasos ya cumplidos, salvo el último, quedan plegados hasta que el cliente los pide. */
  readonly showAllEvents = signal(false);
  readonly hiddenEvents = computed(() => {
    const done = this.shipment()?.timeline.filter((event) => event.state === 'done').length ?? 0;
    return this.showAllEvents() || done < 3 ? 0 : done - 1;
  });
  readonly visibleEvents = computed(() => this.shipment()?.timeline.slice(this.hiddenEvents()) ?? []);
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
    this.showAllEvents.set(false);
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
            : 'No se pudo cargar este envío. Comprueba tu conexión e inténtalo de nuevo.',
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
      const manifest = await this.api.get<ManifiestoCarga>(`/cargas/${encodeURIComponent(this.id())}/manifiesto`);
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

  /** Manifiesto con estructura formal (encabezado con folio, bloques, validación y pie paginado). */
  private async downloadManifestPdf(manifest: ManifiestoCarga): Promise<void> {
    const definicion = await manifiestoPdf(manifest, { logoSvg: await cargarLogo() });
    const blob = await renderPdf(definicion);
    await this.pdfExport.savePdf(
      blob,
      `${manifest.numeroDocumento}.pdf`,
      `Manifiesto ${manifest.numeroDocumento}`,
    );
  }
}
