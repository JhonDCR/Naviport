import { CurrencyPipe } from '@angular/common';
import { FechaCortaPipe, fechaCorta } from '../../../shared/fecha-corta.pipe';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { PortadaComponent } from '../../../shared/components/portada/portada.component';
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
import { cargarLogo, renderPdf } from '../../../shared/documentos/documento-pdf';
import { type ComprobantePago, comprobantePdf } from '../../../shared/documentos/comprobante-pdf';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { PdfExportService } from '../../../core/native/pdf-export.service';
import { environment } from '../../../../environments/environment';
import { esDemo, EsDemoPipe, SinDemoPipe, sinDemo } from '../../demo.pipe';
import { enDias, fechaBreve, miles } from '../../llegada';
import { puertoEscrito } from '../../puertos';
import { viajeEstimado } from '../../viaje-estimado';
import { Refrescable } from '../../refresco-de-pagina';
import {
  CATEGORIAS_MERCANCIA, detalleSolicitud, erroresSolicitud,
  type CategoriaMercancia, type ErroresSolicitud, type SolicitudCotizacion,
} from '../../../shared/formularios-cliente';

type QuoteState = 'pendiente' | 'aprobada' | 'rechazada';
type SimulatedPaymentResult = 'aprobado' | 'rechazado';
/** A quién le toca: al cliente, a Administración o a nadie (cerrada). */
type QuoteGroup = 'accion' | 'revision' | 'cerradas';
type QuoteTone = 'info' | 'action' | 'ok' | 'danger';

interface QuoteStep {
  label: string;
  hint: string;
  tone: QuoteTone;
  filter: QuoteGroup;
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

type SimulatedReceipt = ComprobantePago & { simulado: true };

@Component({
  selector: 'app-cotizaciones-cliente',
  templateUrl: './cotizaciones-cliente.page.html',
  styleUrls: ['./cotizaciones-cliente.page.scss'],
  imports: [AyudaComponent, PortadaComponent,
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
      // Las rutas de las pruebas automáticas no son puertos: no se ofrecen para repetir.
      if (seen.has(key) || esDemo(key)) return [];
      seen.add(key);
      return [{ origen: quote.origen, destino: quote.destino }];
    }).slice(0, 3);
  });
  readonly toastMessage = signal<string | null>(null);
  readonly busyQuoteId = signal<string | null>(null);
  /** Acciones de la pasarela de prueba (forzar un pago rechazado): solo en desarrollo. */
  readonly sandboxTools = !environment.production;
  readonly stateClass: Record<QuoteTone, string> = {
    info: 'es-previsto',
    action: 'es-mar',
    ok: 'es-ok',
    danger: 'es-retraso',
  };
  readonly containerTypes: ReadonlyArray<FreightQuote['tipo']> = ['seco', 'refrigerado', 'especial'];
  readonly groups = computed(() => {
    const groups: Record<QuoteGroup, FreightQuote[]> = { accion: [], revision: [], cerradas: [] };
    for (const quote of this.quotes()) groups[this.quoteStep(quote).filter].push(quote);
    return groups;
  });
  /** Una línea bajo el título: qué hay por atender. */
  readonly resumen = computed(() => {
    const { accion, revision } = this.groups();
    if (accion.length) return accion.length === 1 ? 'Una cotización espera tu respuesta' : `${accion.length} cotizaciones esperan tu respuesta`;
    return revision.length ? 'Estamos calculando tu flete' : 'Te respondemos con el valor del flete';
  });
  /** Las cerradas muestran tres hasta que se piden todas. */
  readonly todasCerradas = signal(false);
  /** Cotización abierta en su hoja; se lee de la lista para que siempre muestre lo último. */
  private readonly detailId = signal<string | null>(null);
  readonly detailQuote = computed(() => this.quotes().find((quote) => quote._id === this.detailId()) ?? null);
  /** Paso de la solicitud: 1, la ruta y los contenedores; 2, la mercancía. */
  readonly requestStep = signal<1 | 2>(1);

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
    this.requestStep.set(1);
    this.formOpen.set(true);
  }

  openQuote(quote: FreightQuote): void {
    this.errorMessage.set(null);
    this.detailId.set(quote._id);
  }

  closeQuote(): void {
    this.detailId.set(null);
  }

  /** Continúa si la ruta, los contenedores y el peso son válidos; la mercancía se revisa al enviar. */
  nextStep(): void {
    const { productos: _pendiente, ...errors } = erroresSolicitud(this.solicitud());
    this.fieldErrors.set(errors);
    this.attempted.set(Object.keys(errors).length > 0);
    if (Object.keys(errors).length) void this.haptics.notifyError();
    else this.requestStep.set(2);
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
      if (Object.keys(errors).some((campo) => campo !== 'productos')) this.requestStep.set(1);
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
      this.toastMessage.set('Precio aceptado. Ya puedes revisar y pagar.');
    });
  }

  /** Cotización cuyo pago se está confirmando en la hoja de resumen; `null` con la hoja cerrada. */
  readonly paymentQuote = signal<FreightQuote | null>(null);

  /** El pago quedó registrado: la misma hoja pasa a mostrar el cierre con el comprobante. */
  readonly paymentDone = signal(false);
  readonly paymentFailed = signal(false);

  /** «Revisar y pagar» no registra nada: abre el resumen con «Volver» y «Confirmar pago». */
  reviewPayment(quote: FreightQuote): void {
    this.errorMessage.set(null);
    this.paymentDone.set(false);
    this.paymentFailed.set(false);
    this.paymentQuote.set(quote);
  }

  closePayment(): void {
    this.paymentQuote.set(null);
    this.errorMessage.set(null);
  }

  /** La hoja sigue abierta mientras se confirma y solo da el pago por hecho si la cotización vuelve pagada. */
  async confirmReviewedPayment(): Promise<void> {
    const quote = this.paymentQuote();
    if (!quote || this.busyQuoteId()) return;
    this.paymentFailed.set(false);
    await this.confirmPayment(quote, 'aprobado');
    const updated = this.quotes().find((item) => item._id === quote._id);
    const paid = updated?.pagoSimulado?.estado === 'aprobado';
    if (updated) this.paymentQuote.set(updated);
    this.paymentDone.set(paid);
    this.paymentFailed.set(!paid);
  }

  /** Solo en desarrollo: registra un pago rechazado y vuelve a la lista, donde se ve el resultado. */
  async simulateRejection(quote: FreightQuote): Promise<void> {
    await this.confirmPayment(quote, 'rechazado');
    if (!this.errorMessage()) this.closeQuote();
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
        hint: 'Esta ruta no está disponible por ahora.',
        tone: 'danger',
        filter: 'cerradas',
      };
    }
    if (quote.estado === 'pendiente') {
      return {
        label: 'En revisión',
        hint: 'Te avisaremos cuando tenga precio.',
        tone: 'info',
        filter: 'revision',
      };
    }
    if (quote.pagoSimulado?.estado === 'aprobado') {
      return {
        label: 'Pagada',
        hint: 'El viaje y los contenedores se asignan aparte.',
        tone: 'ok',
        filter: 'cerradas',
      };
    }
    if (quote.aceptadaEn) {
      return {
        label: 'Falta el pago',
        // El estado ya dice «Falta el pago»: solo se explica si el último intento falló.
        hint: quote.pagoSimulado?.estado === 'rechazado' ? 'El último pago no se completó; inténtalo de nuevo.' : '',
        tone: 'action',
        filter: 'accion',
      };
    }
    return {
      label: 'Precio listo',
      hint: '',
      tone: 'action',
      filter: 'accion',
    };
  }

  /** Puertos de la cotización; con códigos solo si los dos lo tienen. */
  rutaDe(quote: FreightQuote) {
    const origen = puertoEscrito(sinDemo(quote.origen));
    const destino = puertoEscrito(sinDemo(quote.destino));
    return { origen, destino, codigos: !!origen.codigo && !!destino.codigo };
  }

  /** «20 dic», con el año solo si no es el actual. */
  fechaPedido(quote: FreightQuote): string {
    return fechaBreve(fechaCorta(quote.createdAt));
  }

  /** «Unos 16 días por mar (17,120 km)»; vacío si no se reconocen los puertos. */
  tiempoDeViaje(origen: string, destino: string): string {
    const viaje = viajeEstimado(origen, destino);
    return viaje ? `Unos ${enDias(viaje.dias)} por mar (${miles(viaje.km)} km)` : '';
  }

  /** La misma ruta y el mismo tipo de carga, listos para pedirlos otra vez. */
  repetir(quote: FreightQuote): void {
    const { origen, destino } = this.rutaDe(quote);
    this.closeQuote();
    this.openRequest();
    Object.assign(this.request, { origen: origen.nombre, destino: destino.nombre, tipo: quote.tipo, cantidad: quote.cantidad });
  }

  cargoText(cargo: Pick<FreightQuote, 'cantidad' | 'tipo'>): string {
    return `${cargo.cantidad} ${cargo.cantidad === 1 ? 'contenedor' : 'contenedores'}, ${this.containerTypeLabel(cargo.tipo).toLocaleLowerCase('es')}`;
  }

  /** El texto que envió el cliente («Mercancía: … · Productos: …») en líneas con nombre. */
  requestDetails(quote: FreightQuote): Array<{ nombre: string; valor: string }> {
    const details: Array<{ nombre: string; valor: string }> = [];
    // «DEMO · » y los sellos de las pruebas automáticas no son datos de la solicitud.
    for (const part of sinDemo(quote.detalle).split(' · ')) {
      const match = /^(Mercancía|Productos|Peso total estimado|Manejo e indicaciones): (.+)$/s.exec(part);
      const last = details[details.length - 1];
      if (match) details.push({ nombre: { 'Peso total estimado': 'Peso', 'Manejo e indicaciones': 'Cuidados' }[match[1]] ?? match[1], valor: match[2] });
      else if (last) last.valor += ` · ${part}`;
      else if (part.trim() && part !== 'Ruta de prueba') details.push({ nombre: 'Solicitud', valor: sinDemo(part) });
    }
    return details;
  }

  containerTypeLabel(type: FreightQuote['tipo']): string {
    return {
      seco: 'Seco',
      refrigerado: 'Refrigerado',
      especial: 'Especial',
    }[type];
  }

  /** Comprobante con estructura formal (encabezado con folio, detalle del pago, validación y pie paginado). */
  private async createReceiptPdf(receipt: SimulatedReceipt): Promise<void> {
    const definicion = await comprobantePdf(receipt, { logoSvg: await cargarLogo() });
    const blob = await renderPdf(definicion);
    await this.pdfExport.savePdf(
      blob,
      `${receipt.numero}.pdf`,
      `Comprobante ${receipt.numero}`,
    );
  }
}
