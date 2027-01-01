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
import { rutaDeEnvio, titularEnvio } from '../panel-envio';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import { cargarLogo, renderPdf } from '../../../shared/documentos/documento-pdf';
import { type ManifiestoCarga, manifiestoPdf } from '../../../shared/documentos/manifiesto-pdf';
import { rutaPorMar } from '../../../shared/geo/red-maritima';
import { compartirTexto, enlaceCalendario } from '../../compartir';
import { codigoVisible, EsDemoPipe, sinDemo, SinDemoPipe } from '../../demo.pipe';
import { dia } from '../../llegada';
import { envioFijado, fijarEnvio } from '../envio-fijado';
import { ContenedorLlenoComponent } from './contenedor-lleno.component';
import { PreparativosComponent } from './preparativos.component';
import { RutaMapaComponent } from './ruta-mapa.component';

@Component({
  selector: 'app-detalle-pedido',
  templateUrl: './detalle-pedido.page.html',
  styleUrls: ['./detalle-pedido.page.scss'],
  imports: [AyudaComponent, DecimalPipe, IonIcon, IonToast, ContenedorLlenoComponent, PreparativosComponent, RutaMapaComponent, EsDemoPipe, SinDemoPipe],
})
export class DetallePedidoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly pdfExport = inject(PdfExportService);

  readonly id = input<string>('');
  readonly statusInfo = SHIPMENT_STATUS_INFO;
  readonly titularEnvio = titularEnvio;
  readonly rutaDeEnvio = rutaDeEnvio;
  readonly toastOpen = signal(false);
  readonly toastMessage = signal('');
  readonly shipment = signal<MobileShipment | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  /** 400/403/404: el código no existe o no es de esta cuenta; reintentar no ayuda. */
  readonly noDisponible = signal(false);
  readonly creatingManifest = signal(false);
  /** Ruta por mar entre los puertos que la app conoce; si falta alguno, no hay mapa. */
  readonly route = computed(() => {
    const shipment = this.shipment();
    return shipment ? rutaPorMar({ ciudad: shipment.originCity }, { ciudad: shipment.destinationCity }) : null;
  });
  readonly fijado = signal(false);
  /** Llegada como evento de calendario; sin fecha vigente no se ofrece. */
  readonly enlaceLlegada = computed(() => {
    const envio = this.shipment();
    const llegada = envio && envio.status !== 'ENTREGADO' && !envio.arrivalOverdue ? dia(envio.arrivalDate) : null;
    return envio && llegada !== null
      ? enlaceCalendario(`Llega ${codigoVisible(envio.code)} a ${envio.destinationCity}`, llegada, `${rutaDeEnvio(envio)}, buque ${sinDemo(envio.vessel)}. Fecha estimada.`, sinDemo(envio.destinationTerminal))
      : null;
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
      this.fijado.set(envioFijado() === details.id);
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

  async compartir(envio: MobileShipment): Promise<void> {
    const { titular, detalle } = titularEnvio(envio);
    const texto = [`Envío ${codigoVisible(envio.code)}: ${rutaDeEnvio(envio)}`, `${titular}. ${detalle}`, `Buque ${sinDemo(envio.vessel)}, ${Math.round(envio.progress * 100)} % del viaje`].join('\n');
    const resultado = await compartirTexto(`Envío ${codigoVisible(envio.code)}`, texto);
    if (resultado === 'copiado') this.avisar('Copiado. Pégalo en WhatsApp o donde quieras.');
    if (resultado === 'fallo') this.avisar('No se pudo compartir en este teléfono.');
  }

  preguntar(envio: MobileShipment): void {
    void this.router.navigate(['/cliente/perfil'], { queryParams: { soporte: 1, contenedor: envio.code } });
  }

  alternarFijado(envio: MobileShipment): void {
    this.fijado.update((fijado) => !fijado);
    fijarEnvio(this.fijado() ? envio.id : null);
    this.avisar(this.fijado() ? 'Lo verás primero en Inicio.' : 'Inicio vuelve a mostrar el que toque.');
  }

  private avisar(mensaje: string): void {
    this.toastMessage.set(mensaje);
    this.toastOpen.set(true);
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
