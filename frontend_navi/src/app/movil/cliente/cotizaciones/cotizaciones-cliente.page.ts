import { CurrencyPipe } from '@angular/common';
import { FechaCortaPipe } from '../../../shared/fecha-corta.pipe';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonIcon,
  IonInput,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonToast,
} from '@ionic/angular';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { PdfExportService } from '../../../core/native/pdf-export.service';
import { environment } from '../../../../environments/environment';
import { EsDemoPipe, SinDemoPipe } from '../../demo.pipe';
import { Refrescable } from '../../refresco-de-pagina';
import {
  CATEGORIAS_MERCANCIA, detalleSolicitud, erroresSolicitud,
  type CategoriaMercancia, type ErroresSolicitud, type SolicitudCotizacion,
} from '../../../shared/formularios-cliente';

type QuoteState = 'pendiente' | 'aprobada' | 'rechazada';
type SimulatedPaymentResult = 'aprobado' | 'rechazado';
type QuoteFilter = 'todas' | 'accion' | 'revision' | 'cerradas';
type QuoteTone = 'info' | 'action' | 'ok' | 'danger';

interface QuoteStep {
  label: string;
  hint: string;
  tone: QuoteTone;
  filter: Exclude<QuoteFilter, 'todas'>;
}

type CargoCategory = CategoriaMercancia;

interface FreightQuote {
  _id: string;
  origen: string;
  destino: string;
  tipo: 'seco' | 'refrigerado' | 'especial';
  cantidad: number;
  detalle?: string;
  estado: QuoteState;
  mensaje?: string;
  montoUSD?: number;
  createdAt: string;
  aceptadaEn?: string;
  pagoSimulado?: {
    estado: SimulatedPaymentResult;
    referencia: string;
    fecha: string;
    montoUSD: number;
    simulado: true;
  };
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

@Component({
  selector: 'app-cotizaciones-cliente',
  templateUrl: './cotizaciones-cliente.page.html',
  styleUrls: ['./cotizaciones-cliente.page.scss'],
  imports: [AyudaComponent, 
    FormsModule,
    CurrencyPipe,
    FechaCortaPipe,
    IonIcon,
    IonInput,
    IonModal,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
    EsDemoPipe,
    SinDemoPipe,
  ],
})
export class CotizacionesClientePage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadQuotes();
  }

  private readonly api = inject(NaviportApiService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly haptics = inject(HapticsNativeService);
  private readonly pdfExport = inject(PdfExportService);

  readonly quotes = signal<FreightQuote[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly formOpen = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly categories = CATEGORIAS_MERCANCIA;
  /** Errores por campo; se muestran tras el primer intento de envío y se actualizan al escribir. */
  readonly fieldErrors = signal<ErroresSolicitud>({});
  private readonly attempted = signal(false);
  /** Rutas ya pedidas (sin repetir): un toque rellena origen y destino. */
  readonly recentRoutes = computed(() => {
    const seen = new Set<string>();
    return this.quotes().flatMap((quote) => {
      const key = `${quote.origen}→${quote.destino}`.toLocaleLowerCase('es');
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ origen: quote.origen, destino: quote.destino }];
    }).slice(0, 3);
  });
  readonly toastMessage = signal<string | null>(null);
  readonly busyQuoteId = signal<string | null>(null);
  readonly activeFilter = signal<QuoteFilter>('todas');
  /** Acciones de la pasarela de prueba (forzar un pago rechazado): solo en desarrollo. */
  readonly sandboxTools = !environment.production;
  /** El estado se lee por color: «por hacer» en el acento; «en revisión», neutro. */
  readonly toneClass: Record<QuoteTone, string> = {
    info: '',
    action: 'm-status--info',
    ok: 'm-status--ok',
    danger: 'm-status--danger',
  };
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  readonly filters: ReadonlyArray<{ id: QuoteFilter; label: string }> = [
    { id: 'todas', label: 'Todas' },
    { id: 'accion', label: 'Por hacer' },
    { id: 'revision', label: 'En revisión' },
    { id: 'cerradas', label: 'Cerradas' },
  ];
  readonly filterCounts = computed(() => {
    const counts: Record<QuoteFilter, number> = { todas: 0, accion: 0, revision: 0, cerradas: 0 };
    for (const quote of this.quotes()) {
      counts.todas++;
      counts[this.quoteStep(quote).filter]++;
    }
    return counts;
  });
  readonly visibleQuotes = computed(() => {
    const filter = this.activeFilter();
    if (filter !== 'todas') {
      return this.quotes().filter((quote) => this.quoteStep(quote).filter === filter);
    }
    // En «Todas», primero lo que requiere una acción del cliente; dentro de cada grupo se respeta el orden por fecha.
    const priority: Record<Exclude<QuoteFilter, 'todas'>, number> = { accion: 0, revision: 1, cerradas: 2 };
    return [...this.quotes()].sort(
      (a, b) => priority[this.quoteStep(a).filter] - priority[this.quoteStep(b).filter],
    );
  });

  request = {
    origen: '',
    destino: '',
    tipo: 'seco' as FreightQuote['tipo'],
    cantidad: 1 as number | string,
    categoriaMercancia: 'otros' as CargoCategory,
    descripcionMercancia: '',
    pesoEstimadoToneladas: null as number | string | null,
    indicaciones: '',
  };

  constructor() {
    void this.loadQuotes();
  }

  async loadQuotes(): Promise<void> {
    this.loading.set(true);
    this.errorMessage.set(null);
    try {
      this.quotes.set(await this.api.get<FreightQuote[]>('/cotizaciones/mias'));
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error
          ? `No se pudieron cargar las solicitudes: ${error.message}`
          : 'No se pudieron cargar las solicitudes.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  openRequest(): void {
    this.errorMessage.set(null);
    this.fieldErrors.set({});
    this.attempted.set(false);
    this.formOpen.set(true);
  }

  /** Tras el primer intento, cada cambio vuelve a validar para que el error desaparezca al corregirlo. */
  revalidate(): void {
    if (this.attempted()) this.fieldErrors.set(erroresSolicitud(this.solicitud()));
  }

  useRoute(route: { origen: string; destino: string }): void {
    this.request.origen = route.origen;
    this.request.destino = route.destino;
    this.revalidate();
  }

  swapPorts(): void {
    [this.request.origen, this.request.destino] = [this.request.destino, this.request.origen];
    this.revalidate();
  }

  private solicitud(): SolicitudCotizacion {
    const r = this.request;
    return { origen: r.origen, destino: r.destino, cantidad: r.cantidad, categoria: r.categoriaMercancia,
      productos: r.descripcionMercancia, peso: r.pesoEstimadoToneladas, indicaciones: r.indicaciones };
  }

  /** Hay datos escritos en la solicitud que se perderían al cerrarla. */
  private requestDirty(): boolean {
    const r = this.request;
    return !!(r.origen.trim() || r.destino.trim() || r.descripcionMercancia.trim() || r.indicaciones.trim()
      || (r.pesoEstimadoToneladas !== null && String(r.pesoEstimadoToneladas).trim()));
  }

  private confirmDiscardRequest(): Promise<boolean> {
    return this.confirmacion.confirmar({
      titulo: '¿Descartar la solicitud?',
      detalle: 'Se perderán los datos que escribiste.',
      seguro: 'Seguir editando',
      accion: 'Descartar',
    });
  }

  /** `X` de la solicitud: mientras se envía no se cierra; con datos escritos, pregunta antes. */
  async closeRequest(): Promise<void> {
    if (this.submitting()) return;
    if (!this.requestDirty() || (await this.confirmDiscardRequest())) this.formOpen.set(false);
  }

  /** Gesto o fondo: Ionic consulta antes de cerrar. Un cierre ya decidido (`X`, envío) pasa directo. */
  readonly canDismissRequest = async (): Promise<boolean> =>
    !this.formOpen() || (!this.submitting() && (!this.requestDirty() || this.confirmDiscardRequest()));

  async submitRequest(): Promise<void> {
    if (this.submitting()) return;
    const solicitud = this.solicitud();
    const errors = erroresSolicitud(solicitud);
    this.attempted.set(true);
    this.fieldErrors.set(errors);
    this.errorMessage.set(null);
    if (Object.keys(errors).length) {
      void this.haptics.notifyError();
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    try {
      await this.api.post('/cotizaciones', {
        origen: solicitud.origen.trim(),
        destino: solicitud.destino.trim(),
        tipo: this.request.tipo,
        cantidad: Number(solicitud.cantidad),
        detalle: detalleSolicitud(solicitud),
      });
      this.formOpen.set(false);
      this.request = {
        origen: '',
        destino: '',
        tipo: 'seco',
        cantidad: 1,
        categoriaMercancia: 'otros',
        descripcionMercancia: '',
        pesoEstimadoToneladas: null,
        indicaciones: '',
      };
      this.toastMessage.set('Solicitud enviada. Administración revisará la ruta y propondrá un precio.');
      void this.haptics.notifySuccess();
      await this.loadQuotes();
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'No se pudo enviar la solicitud.',
      );
      void this.haptics.notifyError();
    } finally {
      this.submitting.set(false);
    }
  }

  async acceptQuote(quote: FreightQuote): Promise<void> {
    await this.runQuoteAction(quote, async () => {
      await this.api.patch(`/cotizaciones/${encodeURIComponent(quote._id)}/aceptar`, {});
      void this.haptics.notifySuccess();
      this.toastMessage.set('Cotización aceptada. Ya puedes continuar con el pago.');
    });
  }

  async confirmPayment(
    quote: FreightQuote,
    resultado: SimulatedPaymentResult = 'aprobado',
  ): Promise<void> {
    await this.runQuoteAction(quote, async () => {
      await this.api.post(`/cotizaciones/${encodeURIComponent(quote._id)}/pago-simulado`, {
        resultado,
      });
      if (resultado === 'aprobado') {
        void this.haptics.notifySuccess();
        this.toastMessage.set('Pago registrado. Ya puedes descargar el comprobante.');
      } else {
        void this.haptics.notifyWarning();
        this.toastMessage.set('El pago no se completó. Puedes volver a intentarlo.');
      }
    });
  }

  async downloadReceipt(quote: FreightQuote): Promise<void> {
    await this.runQuoteAction(quote, async () => {
      const receipt = await this.api.get<SimulatedReceipt>(
        `/cotizaciones/${encodeURIComponent(quote._id)}/comprobante-simulado`,
      );
      await this.createReceiptPdf(receipt);
      void this.haptics.impactLight();
      this.toastMessage.set(`Comprobante ${receipt.numero} listo.`);
    });
  }

  private async runQuoteAction(
    quote: FreightQuote,
    action: () => Promise<void>,
  ): Promise<void> {
    if (this.busyQuoteId()) return;
    this.busyQuoteId.set(quote._id);
    this.errorMessage.set(null);
    try {
      await action();
      await this.loadQuotes();
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'No pudimos completar la acción. Revisa la conexión y vuelve a intentarlo.',
      );
      void this.haptics.notifyError();
    } finally {
      this.busyQuoteId.set(null);
    }
  }

  /** Situación de la cotización en palabras del cliente: qué pasa y qué le toca hacer. */
  quoteStep(quote: FreightQuote): QuoteStep {
    if (quote.estado === 'rechazada') {
      return {
        label: 'Rechazada',
        hint: 'Administración no puede ofrecer esta ruta por ahora.',
        tone: 'danger',
        filter: 'cerradas',
      };
    }
    if (quote.estado === 'pendiente') {
      return {
        label: 'En revisión',
        hint: 'Administración está preparando el precio. Te avisaremos cuando esté listo.',
        tone: 'info',
        filter: 'revision',
      };
    }
    if (quote.pagoSimulado?.estado === 'aprobado') {
      return {
        label: 'Pagada',
        hint: 'Pago registrado. La asignación del viaje y los contenedores se coordina aparte.',
        tone: 'ok',
        filter: 'cerradas',
      };
    }
    if (quote.aceptadaEn) {
      return {
        label: 'Falta el pago',
        hint: quote.pagoSimulado?.estado === 'rechazado'
          ? 'El último pago no se completó. Puedes intentarlo de nuevo.'
          : 'Aceptaste el precio. Registra el pago para reservar el servicio.',
        tone: 'action',
        filter: 'accion',
      };
    }
    return {
      label: 'Precio listo',
      hint: 'Revisa el precio propuesto y acéptalo para continuar con el pago.',
      tone: 'action',
      filter: 'accion',
    };
  }

  isExpanded(id: string): boolean {
    return this.expanded().has(id);
  }

  toggleExpanded(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  containerTypeLabel(type: FreightQuote['tipo']): string {
    return {
      seco: 'Seco',
      refrigerado: 'Refrigerado',
      especial: 'Carga especial',
    }[type];
  }

  private async createReceiptPdf(receipt: SimulatedReceipt): Promise<void> {
    const [pdfMakeModule, { default: virtualFileSystem }] = await Promise.all([
      import('pdfmake/build/pdfmake'),
      import('pdfmake/build/vfs_fonts'),
    ]);
    const pdfMake = ('default' in pdfMakeModule
      ? pdfMakeModule.default
      : pdfMakeModule) as typeof import('pdfmake/build/pdfmake');
    pdfMake.addVirtualFileSystem(virtualFileSystem);

    const content: Content[] = [
      { text: 'NaviPort · Comprobante de pago', style: 'header' },
      { text: 'COMPROBANTE DE REFERENCIA · SIN VALIDEZ FISCAL', style: 'warning' },
      { text: `Número: ${receipt.numero}`, margin: [0, 12, 0, 4] },
      { text: `Emisión: ${new Date(receipt.fechaEmision).toLocaleString('es-EC')}` },
      { text: `Referencia: ${receipt.referenciaPago}`, margin: [0, 0, 0, 14] },
      { text: 'Cliente', style: 'section' },
      receipt.cliente,
      { text: 'Servicio cotizado', style: 'section' },
      `Ruta: ${receipt.origen} → ${receipt.destino}`,
      `Tipo: ${receipt.tipo} · Contenedores: ${receipt.cantidad}`,
      { text: `Total: USD ${receipt.montoUSD.toFixed(2)}`, style: 'total' },
      { text: receipt.aviso, style: 'warning', margin: [0, 16, 0, 0] },
    ];
    const document: TDocumentDefinitions = {
      content,
      styles: {
        header: { fontSize: 18, bold: true, color: '#005cff', margin: [0, 0, 0, 12] },
        section: { fontSize: 12, bold: true, margin: [0, 12, 0, 5] },
        total: { fontSize: 15, bold: true, margin: [0, 18, 0, 0] },
        warning: { fontSize: 10, bold: true, color: '#9a3412' },
      },
      defaultStyle: { fontSize: 11 },
    };
    const blob = await pdfMake.createPdf(document).getBlob();
    await this.pdfExport.savePdf(
      blob,
      `${receipt.numero}.pdf`,
      `Comprobante ${receipt.numero}`,
    );
  }
}
