import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonIcon,
  IonInput,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonToast,
} from '@ionic/angular';
import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { PdfExportService } from '../../../core/native/pdf-export.service';

type QuoteState = 'pendiente' | 'aprobada' | 'rechazada';
type SimulatedPaymentResult = 'aprobado' | 'rechazado';
type CargoCategory = 'alimentos' | 'textiles' | 'maquinaria' | 'electronica' | 'materias_primas' | 'otros';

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
  imports: [
    FormsModule,
    CurrencyPipe,
    DatePipe,
    IonBadge,
    IonButton,
    IonCard,
    IonCardContent,
    IonIcon,
    IonInput,
    IonModal,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonToast,
  ],
})
export class CotizacionesClientePage {
  private readonly api = inject(NaviportApiService);
  private readonly router = inject(Router);
  private readonly haptics = inject(HapticsNativeService);
  private readonly pdfExport = inject(PdfExportService);

  readonly quotes = signal<FreightQuote[]>([]);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly formOpen = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly toastMessage = signal<string | null>(null);
  readonly busyQuoteId = signal<string | null>(null);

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

  goHome(): void {
    void this.router.navigateByUrl('/cliente/inicio');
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
    this.formOpen.set(true);
  }

  closeRequest(): void {
    if (!this.submitting()) this.formOpen.set(false);
  }

  async submitRequest(): Promise<void> {
    const origen = this.request.origen.trim();
    const destino = this.request.destino.trim();
    const cantidad = Number(this.request.cantidad);
    const pesoBruto = this.request.pesoEstimadoToneladas;
    const pesoEstimado = pesoBruto === null || String(pesoBruto).trim() === ''
      ? Number.NaN
      : Number(pesoBruto);
    if (origen.length < 2 || destino.length < 2 || origen.toLocaleLowerCase('es') === destino.toLocaleLowerCase('es')) {
      this.errorMessage.set('Escribe un origen y un destino distintos.');
      return;
    }
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) {
      this.errorMessage.set('La cantidad debe estar entre 1 y 500 contenedores.');
      return;
    }
    if (this.request.descripcionMercancia.trim().length < 3) {
      this.errorMessage.set('Describe qué productos o mercancía deseas transportar.');
      return;
    }
    if (
      !Number.isFinite(pesoEstimado) ||
      pesoEstimado <= 0 ||
      pesoEstimado > 100_000
    ) {
      this.errorMessage.set('Indica un peso total estimado mayor que cero y menor a 100 000 toneladas.');
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);
    try {
      await this.api.post('/cotizaciones', {
        origen,
        destino,
        tipo: this.request.tipo,
        cantidad,
        detalle: this.cargoDescription(pesoEstimado),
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
        this.toastMessage.set('Pago simulado aprobado. Ya puedes descargar el comprobante.');
      } else {
        void this.haptics.notifyWarning();
        this.toastMessage.set('Pago simulado rechazado. Puedes volver a intentarlo.');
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
        error instanceof Error ? error.message : 'No se pudo completar la acción.',
      );
      void this.haptics.notifyError();
    } finally {
      this.busyQuoteId.set(null);
    }
  }

  quoteStateLabel(state: QuoteState): string {
    return {
      pendiente: 'Pendiente de respuesta',
      aprobada: 'Cotización aprobada',
      rechazada: 'Cotización rechazada',
    }[state];
  }

  containerTypeLabel(type: FreightQuote['tipo']): string {
    return {
      seco: 'Contenedor seco',
      refrigerado: 'Refrigerado',
      especial: 'Carga especial',
    }[type];
  }

  paymentStateLabel(quote: FreightQuote): string {
    if (quote.pagoSimulado?.estado === 'aprobado') return 'Pago completado';
    if (quote.pagoSimulado?.estado === 'rechazado') return 'Pago no completado · puedes reintentar';
    if (quote.aceptadaEn) return 'Aceptada · pago pendiente';
    return 'Pendiente de aceptación';
  }

  cargoCategoryLabel(category: CargoCategory): string {
    return {
      alimentos: 'Alimentos y bebidas',
      textiles: 'Textiles y confecciones',
      maquinaria: 'Maquinaria y repuestos',
      electronica: 'Electrónica',
      materias_primas: 'Materias primas',
      otros: 'Otros productos',
    }[category];
  }

  private cargoDescription(pesoEstimado: number): string {
    const details = [
      `Mercancía: ${this.cargoCategoryLabel(this.request.categoriaMercancia)}`,
      `Productos: ${this.request.descripcionMercancia.trim()}`,
      `Peso total estimado: ${pesoEstimado} t`,
      this.request.indicaciones.trim()
        ? `Manejo e indicaciones: ${this.request.indicaciones.trim()}`
        : '',
    ].filter(Boolean);
    return details.join(' · ').slice(0, 600);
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
