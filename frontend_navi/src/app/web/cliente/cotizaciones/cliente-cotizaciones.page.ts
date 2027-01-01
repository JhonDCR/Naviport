import { Component, afterRenderEffect, computed, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addOutline, arrowForward, documentTextOutline, swapHorizontalOutline } from 'ionicons/icons';
import { QuotesPage, type Quote } from '../../shared/cotizaciones/quotes.page';
import { cotizacionPdf } from '../../shared/documentos/cotizacion-pdf';
import { downloadFile } from '../../shared/ui/download-file';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { capital, dayLabel, shipmentDate, type Tono } from '../envio';
import { DialogCloseComponent } from '../../shared/ui/dialog-close.component';
import { VacioComponent } from '../vacio.component';
import type { Tono as TonoDocumento } from '../../../shared/documentos/documento-pdf';
import {
  CAMPOS_SOLICITUD, CATEGORIAS_MERCANCIA, detalleSolicitud, erroresSolicitud,
  type CampoSolicitud, type CategoriaMercancia, type ErroresSolicitud, type SolicitudCotizacion,
} from '../../../shared/formularios-cliente';

const tabs = [
  { value: 'todas', label: 'Todas' },
  { value: 'responder', label: 'Por aceptar' },
  { value: 'revision', label: 'En revisión' },
  { value: 'aceptadas', label: 'Aceptadas' },
  { value: 'rechazadas', label: 'Rechazadas' },
] as const;
type Tab = (typeof tabs)[number]['value'];
type Stage = Exclude<Tab, 'todas'>;
const stages: Record<Stage, { label: string; tone: Tono; step: number }> = {
  responder: { label: 'Por aceptar', tone: 'info', step: 2 },
  revision: { label: 'En revisión', tone: 'pending', step: 1 },
  aceptadas: { label: 'Aceptada', tone: 'success', step: 3 },
  rechazadas: { label: 'Rechazada', tone: 'danger', step: 1 },
};

/** Color del estado en el PDF. */
const pdfTones: Partial<Record<Tono, TonoDocumento>> = { success: 'ok', pending: 'aviso', danger: 'peligro' };

const dayMs = 86_400_000;
/** Días tras los que conviene repasar una respuesta antes de aceptarla. */
const reviewAfterDays = 7;
const cargoTypes = [
  { value: 'seco', label: 'Seco', hint: 'Cajas, palés y mercancía general.' },
  { value: 'refrigerado', label: 'Refrigerado', hint: 'Carga que necesita temperatura controlada.' },
  { value: 'especial', label: 'Especial', hint: 'Maquinaria o piezas fuera de medida.' },
] as const;

function readRequest(form: HTMLFormElement): SolicitudCotizacion {
  const input = new FormData(form);
  const text = (name: CampoSolicitud | 'categoria' | 'indicaciones') => String(input.get(name) ?? '');
  return {
    origen: text('origen'), destino: text('destino'), cantidad: text('cantidad'), peso: text('peso'),
    categoria: (text('categoria') || 'otros') as CategoriaMercancia, productos: text('productos'), indicaciones: text('indicaciones'),
  };
}

function stageOf(quote: Quote): Stage {
  if (quote.estado === 'aprobada') return quote.aceptadaEn ? 'aceptadas' : 'responder';
  return quote.estado === 'rechazada' ? 'rechazadas' : 'revision';
}

/** Cotizaciones del Cliente: solicitar y aceptar. La lógica y la API son las de `QuotesPage`. */
@Component({
  selector: 'app-cliente-cotizaciones',
  imports: [DialogCloseComponent, IonIcon, PanelDetalleComponent, RouterLink, VacioComponent, WebSkeletonComponent],
  templateUrl: './cliente-cotizaciones.page.html',
  styleUrl: './cliente-cotizaciones.page.scss',
})
export class ClienteCotizacionesPage extends QuotesPage {
  private readonly panel = viewChild.required(PanelDetalleComponent);
  readonly icons = { addOutline, arrowForward, documentTextOutline, swapHorizontalOutline };
  readonly day = dayLabel;
  readonly capital = capital;
  readonly steps = ['Solicitada', 'Cotizada', 'Aceptada'];
  readonly cargoTypes = cargoTypes;
  readonly categories = CATEGORIAS_MERCANCIA;
  /** Errores de todos los campos; solo se muestran los de campos ya visitados o tras intentar enviar. */
  private readonly fieldErrors = signal<ErroresSolicitud>({});
  private readonly touched = signal<ReadonlySet<string>>(new Set());
  readonly shownErrors = computed(() => {
    const touched = this.touched();
    return Object.fromEntries(Object.entries(this.fieldErrors()).filter(([field]) => touched.has(field))) as ErroresSolicitud;
  });
  readonly tab = signal<Tab>('todas');
  readonly search = signal('');
  /** Cotización abierta en el panel lateral; desde ahí se acepta. */
  readonly opened = signal<Quote | null>(null);
  readonly panelError = signal('');
  readonly pdfBusy = signal(false);
  /** Días desde la respuesta, solo cuando ya pasó tiempo suficiente para repasarla. */
  readonly waitingDays = computed(() => {
    const quote = this.opened();
    if (!quote || !this.canAccept(quote)) return 0;
    const answered = shipmentDate(quote?.decididoEn ?? quote?.createdAt);
    const days = answered === null ? 0 : Math.floor((Date.now() - answered) / dayMs);
    return days >= reviewAfterDays ? days : 0;
  });

  readonly options = computed(() => tabs
    .map(tab => ({ ...tab, count: this.quotes().filter(quote => tab.value === 'todas' || stageOf(quote) === tab.value).length }))
    .filter(tab => tab.count || tab.value === 'todas' || tab.value === this.tab()));
  readonly awaiting = computed(() => this.quotes().filter(quote => stageOf(quote) === 'responder').length);
  /** Puertos ya usados por el cliente: sugerencias del formulario. */
  readonly ports = computed(() => [...new Set(this.quotes().flatMap(item => [item.origen, item.destino]))].sort((a, b) => a.localeCompare(b, 'es')));
  /** Primero lo que espera una respuesta del cliente. */
  readonly shown = computed(() => {
    const term = this.search().trim().toLocaleLowerCase('es');
    const tab = this.tab();
    return this.quotes()
      .filter(item => (tab === 'todas' || stageOf(item) === tab)
        && `${item.origen} ${item.destino} ${item.detalle ?? ''}`.toLocaleLowerCase('es').includes(term))
      .sort((a, b) => Number(stageOf(b) === 'responder') - Number(stageOf(a) === 'responder'));
  });

  constructor() {
    super();
    // Desde otra pantalla se llega con `?estado=responder`, `?nueva=1` o `?solicitud=`: se aplica una vez y se limpia la dirección.
    afterRenderEffect(() => {
      const query = this.query();
      const id = this.selectedId();
      if (id) {
        // Desde un aviso se abre su cotización sobre la lista completa.
        if (this.loading()) return;
        const quote = this.quotes().find(item => item._id === id);
        if (quote) this.openQuote(quote); else this.error.set('Esa cotización ya no está disponible.');
      } else if (query.get('estado') === 'responder') this.tab.set('responder');
      else if (query.has('nueva')) this.openRequest();
      else return;
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    });
  }

  override openRequest(): void {
    this.fieldErrors.set({});
    this.touched.set(new Set());
    super.openRequest();
  }

  /** Al salir de un campo, sus errores pasan a verse. */
  touch(field: unknown): void {
    if (typeof field === 'string' && field && !this.touched().has(field)) this.touched.update(set => new Set(set).add(field));
  }

  override validateQuote(form: HTMLFormElement): void {
    this.fieldErrors.set(erroresSolicitud(readRequest(form)));
    this.formError.set('');
  }

  swapPorts(form: HTMLFormElement): void {
    const [origin, destination] = [form['origen'], form['destino']] as HTMLInputElement[];
    [origin.value, destination.value] = [destination.value, origin.value];
    this.validateQuote(form);
  }

  /** Misma solicitud que la app móvil: ruta, contenedores, mercancía, productos y peso, validados campo a campo. */
  override async submitQuote(form: HTMLFormElement): Promise<void> {
    if (this.saving()) return;
    const request = readRequest(form);
    const errors = erroresSolicitud(request);
    this.fieldErrors.set(errors);
    const first = CAMPOS_SOLICITUD.find(field => errors[field]);
    if (first) {
      this.touched.set(new Set(CAMPOS_SOLICITUD));
      (form.elements.namedItem(first) as HTMLElement | null)?.focus();
      return;
    }
    const payload = { origen: request.origen.trim(), destino: request.destino.trim(), tipo: new FormData(form).get('tipo'),
      cantidad: Number(request.cantidad), detalle: detalleSolicitud(request) };
    if (await this.save('cotizaciones', 'POST', payload)) {
      form.reset();
      this.requestDialog()?.nativeElement.close();
      this.filter.set('');
      this.tab.set('todas');
      this.notice.set('Solicitud enviada. Puedes seguir su estado aquí.');
    }
  }

  canAccept(quote: Quote): boolean {
    return stageOf(quote) === 'responder';
  }

  openQuote(quote: Quote): void {
    this.panelError.set('');
    this.opened.set(quote);
    this.panel().open();
  }

  closeQuote(): void {
    this.panel().close();
  }

  async confirmAccept(): Promise<void> {
    const quote = this.opened();
    if (!quote) return;
    await this.acceptQuote(quote);
    this.closeQuote();
  }

  async downloadQuote(): Promise<void> {
    const quote = this.opened();
    if (!quote || this.pdfBusy()) return;
    this.pdfBusy.set(true);
    this.panelError.set('');
    try {
      const { label, tone } = this.stage(quote);
      downloadFile(await cotizacionPdf(quote, { label, tono: pdfTones[tone] ?? 'neutro' }, this.session.session()?.usuario.nombre));
    } catch {
      this.panelError.set('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.pdfBusy.set(false);
    }
  }

  cargo(quote: Quote): string {
    return `${quote.cantidad} ${quote.cantidad === 1 ? 'contenedor' : 'contenedores'} · ${capital(quote.tipo)}`;
  }

  stage(quote: Quote): (typeof stages)[Stage] {
    return stages[stageOf(quote)];
  }
}
