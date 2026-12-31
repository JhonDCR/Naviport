import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addOutline, boatOutline, chevronBack, chevronForward } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import type { Aviso } from '../avisos/cliente-avisos.component';
import { arrivalNote, dayLabel, shipmentDate, shipmentPhoto, shipmentRoute, shipmentState, shipmentTone, type EnvioWeb, type Tono } from '../envio';
import { RutaEnvioComponent } from '../ruta-envio.component';
import { LlegadasComponent } from './llegadas.component';
import { VacioComponent } from '../vacio.component';

interface CotizacionResumen {
  _id: string;
  estado: 'pendiente' | 'aprobada' | 'rechazada';
  origen?: string;
  destino?: string;
  aceptadaEn?: string;
  montoUSD?: number;
}

export interface ResumenVista {
  totalContenedores: number;
  enCurso: number;
  completados: number;
  cargaDestacada: EnvioWeb | null;
  cargas: EnvioWeb[];
  avisos: Aviso[];
  cotizaciones: CotizacionResumen[];
}

interface Pendiente {
  key: string;
  tone: Tono;
  title: string;
  text: string;
  link: string[];
  query?: Record<string, string>;
}

const maxPending = 4;
const maxSlides = 6;
const maxNews = 4;
const maxArrivals = 7;
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

function eta(item: EnvioWeb): number {
  return shipmentDate(item.viaje.llegadaEstimada) ?? Number.POSITIVE_INFINITY;
}

/** Inicio del Cliente: qué hacer ahora, el envío más próximo y lo último que ocurrió. Las secciones sin datos no se muestran. */
@Component({
  selector: 'app-cliente-inicio',
  imports: [IonIcon, LlegadasComponent, RouterLink, RutaEnvioComponent, VacioComponent],
  templateUrl: './cliente-inicio.component.html',
  styleUrl: './cliente-inicio.component.scss',
})
export class ClienteInicioComponent {
  private readonly session = inject(WebSessionService).session;
  readonly data = input.required<ResumenVista>();
  readonly warning = input('');
  readonly icons = { addOutline, boatOutline, chevronBack, chevronForward };
  readonly day = dayLabel;
  readonly photo = shipmentPhoto;
  readonly state = shipmentState;
  readonly tone = shipmentTone;
  readonly name = computed(() => this.session()?.usuario.nombre.trim() || '');

  readonly active = computed(() => this.data().cargas.filter(item => item.viaje.estado !== 'finalizado')
    .sort((a, b) => eta(a) - eta(b)));
  /** Primeras llegadas para el calendario; el resto está en Envíos. */
  readonly arrivals = computed(() => this.active().slice(0, maxArrivals));
  private readonly delayed = computed(() => this.active().filter(item => item.viaje.estado === 'retrasado'));

  readonly summary = computed(() => {
    const { enCurso, totalContenedores } = this.data();
    if (!totalContenedores) return 'Aquí verás el avance de tus envíos.';
    if (!enCurso) return 'Todos tus envíos fueron entregados.';
    const delayed = this.delayed().length;
    return `Tienes ${enCurso} ${enCurso === 1 ? 'envío' : 'envíos'} en curso${delayed ? `, ${delayed} con retraso` : ''}.`;
  });

  /** El próximo en llegar; si ninguno tiene fecha futura, el que destaca el servidor. */
  readonly featured = computed(() => {
    const now = Date.now();
    const next = this.active().find(item => Number.isFinite(eta(item)) && eta(item) >= now) ?? this.data().cargaDestacada;
    return next && next.viaje.estado !== 'finalizado' ? next : null;
  });
  readonly slides = computed(() => {
    const first = this.featured();
    const rest = this.active().filter(item => item.id !== first?.id);
    return (first ? [first, ...rest] : rest).slice(0, maxSlides).map(item => ({
      ...item, note: arrivalNote(shipmentDate(item.viaje.llegadaEstimada), item.viaje.estado),
    }));
  });
  readonly slide = signal(0);

  readonly figures = computed(() => [
    { label: 'En curso', value: this.active().length, link: '/portal-cliente/envios', query: { estado: 'curso' } },
    { label: 'Con retraso', value: this.delayed().length, link: '/portal-cliente/envios', query: { estado: 'retraso' }, alert: true },
    { label: 'Entregados', value: this.data().completados, link: '/portal-cliente/envios', query: { estado: 'entregados' } },
    { label: 'Cotizaciones por aceptar', value: this.openQuotes().length, link: '/portal-cliente/cotizaciones', query: { estado: 'responder' } },
  ]);

  private readonly openQuotes = computed(() => this.data().cotizaciones
    .filter(item => item.estado === 'aprobada' && !item.aceptadaEn));

  readonly pending = computed<Pendiente[]>(() => {
    return [
      ...this.delayed().map((item): Pendiente => ({
        key: item.id, tone: 'danger', title: item.codigoContenedor, text: `Con retraso · ${shipmentRoute(item.viaje)}`,
        link: ['/portal-cliente/envios', item.id],
      })),
      ...this.openQuotes().map((quote): Pendiente => ({
        key: quote._id, tone: 'info', title: [quote.origen, quote.destino].filter(Boolean).join(' → '),
        text: ['Cotización por aceptar', quote.montoUSD && moneyFormat.format(quote.montoUSD)].filter(Boolean).join(' · '),
        link: ['/portal-cliente/cotizaciones'], query: { solicitud: quote._id },
      })),
    ].slice(0, maxPending);
  });

  /** Novedades reales: se omiten los anuncios de llegada de envíos entregados o cuya fecha ya pasó. */
  readonly news = computed(() => {
    const now = Date.now();
    const upcoming = new Set(this.active().filter(item => eta(item) >= now).map(item => item.codigoContenedor));
    return this.data().avisos
      .filter(notice => notice.tipo !== 'arribo_proximo' || upcoming.has(notice.codigoContenedor ?? ''))
      .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha)).slice(0, maxNews);
  });

  noticeLink(notice: Aviso): string[] {
    return notice.codigoContenedor ? ['/portal-cliente/envios', notice.codigoContenedor] : ['/portal-cliente/notificaciones'];
  }

  onScroll(track: HTMLElement): void {
    this.slide.set(Math.round(track.scrollLeft / Math.max(1, track.clientWidth)));
  }

  show(track: HTMLElement, index: number): void {
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollTo({ left: index * track.clientWidth, behavior });
  }
}
