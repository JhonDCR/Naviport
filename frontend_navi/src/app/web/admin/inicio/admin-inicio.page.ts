import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { loadTrips } from '../../shared/paneles/board-api';
import { tripRoute, tripStatusLabels, type Trip } from '../../shared/paneles/board-data';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { adminNavItems } from '../admin-navigation';
import { TablerosStore } from '../tableros/tableros.store';

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; value: T };

const attentionLimit = 5;
const etaFormat = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
/** Accesos directos: rutas del menú con una descripción de para qué sirven. */
const shortcuts: Record<string, string> = {
  '/admin/tableros': 'Crea, edita y publica tableros para Gerencia.',
  '/admin/viajes': 'Programa viajes y actualiza su estado.',
  '/admin/cotizaciones': 'Responde solicitudes de clientes.',
  '/admin/usuarios': 'Altas, roles y suspensión de cuentas.',
  '/admin/reportes': 'Indicadores financieros y exportación.',
  '/admin/buques': 'Directorio y estado operativo de la flota.',
};

/** `/admin/inicio`: estado operativo del día y accesos a las tareas frecuentes. */
@Component({
  selector: 'app-admin-inicio',
  imports: [IonIcon, RouterLink, WebSkeletonComponent],
  templateUrl: './admin-inicio.page.html',
  styleUrl: './admin-inicio.page.scss',
})
export class AdminInicioPage {
  private readonly sessions = inject(WebSessionService);
  private readonly retry = signal(0);
  readonly boards = inject(TablerosStore);
  readonly trips = signal<Load<Trip[]>>({ kind: 'loading' });
  readonly pendingQuotes = signal<Load<number>>({ kind: 'loading' });
  readonly name = computed(() => this.sessions.session()?.usuario.nombre.split(' ')[0] ?? '');
  readonly shortcuts = adminNavItems.filter(item => item.path in shortcuts).map(item => ({ ...item, description: shortcuts[item.path] }));
  readonly statusLabels = tripStatusLabels;

  readonly tripCounts = computed(() => {
    const state = this.trips();
    if (state.kind !== 'ready') return null;
    const count = (status: Trip['estado']) => state.value.filter(trip => trip.estado === status).length;
    return { enRuta: count('en_ruta'), programados: count('programado'), retrasados: count('retrasado') };
  });
  readonly attention = computed(() => {
    const state = this.trips();
    if (state.kind !== 'ready') return [];
    return state.value.filter(trip => trip.estado === 'retrasado').slice(0, attentionLimit).map(trip => ({
      code: trip.codigo, route: tripRoute(trip), vessel: trip.buqueId?.nombre ?? 'Buque por confirmar',
      eta: this.eta(trip.fechas?.llegadaEstimada),
    }));
  });
  readonly boardSummary = computed(() => {
    const boards = this.boards.boards();
    return { total: boards.length, published: boards.filter(board => this.boards.status(board) !== 'draft').length };
  });

  constructor() {
    effect(() => {
      this.sessions.session();
      this.boards.ensureLoaded();
    });
    effect(onCleanup => {
      this.retry();
      const token = this.sessions.session()?.accessToken;
      this.trips.set({ kind: 'loading' });
      this.pendingQuotes.set({ kind: 'loading' });
      if (!token) return;
      const controller = new AbortController();
      void this.load(token, controller.signal);
      onCleanup(() => controller.abort());
    });
  }

  reload(): void {
    this.retry.update(value => value + 1);
  }

  private eta(value?: string): string {
    const time = Date.parse(value ?? '');
    return Number.isFinite(time) ? etaFormat.format(time) : 'Sin fecha';
  }

  /** Cada fuente falla por separado: un error de cotizaciones no oculta los viajes. */
  private async load(token: string, signal: AbortSignal): Promise<void> {
    const [trips, quotes] = await Promise.allSettled([loadTrips(token, signal), this.loadPendingQuotes(token, signal)]);
    if (signal.aborted) return;
    this.trips.set(trips.status === 'fulfilled' ? { kind: 'ready', value: trips.value } : { kind: 'error' });
    this.pendingQuotes.set(quotes.status === 'fulfilled' ? { kind: 'ready', value: quotes.value } : { kind: 'error' });
  }

  private async loadPendingQuotes(token: string, signal: AbortSignal): Promise<number> {
    const response = await webRequest('cotizaciones', { token, signal });
    if (!response.ok) throw new Error('Quotes request failed');
    const data = await readWebData(response);
    if (!Array.isArray(data)) throw new Error('Invalid quotes');
    return data.filter(item => isRecord(item) && item['estado'] === 'pendiente').length;
  }
}
