import { CurrencyPipe } from '@angular/common';
import { Component, ElementRef, afterRenderEffect, computed, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addOutline, arrowForward, boat, checkmark, documentTextOutline, swapHorizontalOutline } from 'ionicons/icons';
import { QuotesPage, type Quote } from '../../shared/cotizaciones/quotes.page';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { dayLabel, shipmentDate, type Tono } from '../envio';
import { DialogCloseComponent } from '../../shared/ui/dialog-close.component';
import { VacioComponent } from '../vacio.component';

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

const dayMs = 86_400_000;
/** Días tras los que conviene repasar una respuesta antes de aceptarla. */
const reviewAfterDays = 7;
const cargoTypes = [
  { value: 'seco', label: 'Seco', hint: 'Cajas, palés y mercancía general.' },
  { value: 'refrigerado', label: 'Refrigerado', hint: 'Carga que necesita temperatura controlada.' },
  { value: 'especial', label: 'Especial', hint: 'Maquinaria o piezas fuera de medida.' },
] as const;

function stageOf(quote: Quote): Stage {
  if (quote.estado === 'aprobada') return quote.aceptadaEn ? 'aceptadas' : 'responder';
  return quote.estado === 'rechazada' ? 'rechazadas' : 'revision';
}

/** Cotizaciones del Cliente: solicitar y aceptar. La lógica y la API son las de `QuotesPage`. */
@Component({
  selector: 'app-cliente-cotizaciones',
  imports: [CurrencyPipe, DialogCloseComponent, IonIcon, RouterLink, VacioComponent, WebSkeletonComponent],
  templateUrl: './cliente-cotizaciones.page.html',
  styleUrl: './cliente-cotizaciones.page.scss',
})
export class ClienteCotizacionesPage extends QuotesPage {
  private readonly acceptDialog = viewChild.required<ElementRef<HTMLDialogElement>>('acceptDialog');
  readonly icons = { addOutline, arrowForward, boat, checkmark, documentTextOutline, swapHorizontalOutline };
  readonly day = dayLabel;
  readonly steps = ['Solicitada', 'Cotizada', 'Aceptada'];
  readonly cargoTypes = cargoTypes;
  readonly tab = signal<Tab>('todas');
  readonly search = signal('');
  /** Cotización que el cliente está a punto de aceptar. */
  readonly accepting = signal<Quote | null>(null);
  /** Días desde la respuesta, solo cuando ya pasó tiempo suficiente para repasarla. */
  readonly waitingDays = computed(() => {
    const quote = this.accepting();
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
    if (this.selectedId()) return this.visible();
    const term = this.search().trim().toLocaleLowerCase('es');
    const tab = this.tab();
    return this.quotes()
      .filter(item => (tab === 'todas' || stageOf(item) === tab)
        && `${item.origen} ${item.destino} ${item.detalle ?? ''}`.toLocaleLowerCase('es').includes(term))
      .sort((a, b) => Number(stageOf(b) === 'responder') - Number(stageOf(a) === 'responder'));
  });

  constructor() {
    super();
    // Desde otra pantalla se llega con `?estado=responder` o `?nueva=1`: se aplica una vez y se limpia la dirección.
    afterRenderEffect(() => {
      const query = this.query();
      if (query.get('estado') === 'responder') this.tab.set('responder');
      else if (query.has('nueva')) this.openRequest();
      else return;
      void this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    });
  }

  swapPorts(form: HTMLFormElement): void {
    const [origin, destination] = [form['origen'], form['destino']] as HTMLInputElement[];
    [origin.value, destination.value] = [destination.value, origin.value];
    this.validateQuote(form);
  }

  override async submitQuote(form: HTMLFormElement): Promise<void> {
    await super.submitQuote(form);
    if (!this.formError()) this.tab.set('todas');
  }

  askAccept(quote: Quote): void {
    this.accepting.set(quote);
    this.acceptDialog().nativeElement.showModal();
  }

  async confirmAccept(): Promise<void> {
    const quote = this.accepting();
    if (!quote) return;
    await this.acceptQuote(quote);
    this.acceptDialog().nativeElement.close();
  }

  cargo(quote: Quote): string {
    return `${quote.cantidad} ${quote.cantidad === 1 ? 'contenedor' : 'contenedores'} · ${quote.tipo}`;
  }

  stage(quote: Quote): (typeof stages)[Stage] {
    return stages[stageOf(quote)];
  }
}
