import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  addOutline, boatOutline, chatbubblesOutline, chevronForwardOutline, constructOutline, documentTextOutline, gridOutline,
  mapOutline, peopleOutline, timeOutline,
} from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../../shared/api/web-api';
import { situacion, type Mantenimiento } from '../../shared/mantenimientos/mantenimiento';
import { auditAction, userNames } from '../../shared/operacion/operation-sources';
import { loadTrips } from '../../shared/paneles/board-api';
import { tripRoute, tripStatusLabels, type Trip } from '../../shared/paneles/board-data';
import { daysFromToday, formatDate, formatLongDate, formatTime, plural, relativeDay } from '../../shared/ui/format';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { TablerosStore } from '../tableros/tableros.store';

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; value: T };
interface Fleet { total: number; enMantenimiento: number; inactivos: number }
interface Maintenance { overdue: number; thisWeek: number }
/** Cuentas por rol y suspendidas: la suspensión revoca la sesión en Redis al instante. */
interface Accounts { total: number; suspended: number; roles: readonly { role: string; label: string; count: number }[] }
interface Activity { key: string; action: string; who: string; when: string }
/** Tarea pendiente de Administración: un tono, qué pasa y dónde se resuelve. */
interface Task {
  key: string;
  tone: 'danger' | 'pending' | 'info';
  icon: string;
  title: string;
  detail: string;
  link: string;
  query?: Record<string, string>;
  action: string;
}

const etaFormat = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', timeZone: 'America/Guayaquil' });
const delayedLimit = 3;
const arrivalsLimit = 5;
const activityLimit = 6;
const roleLabels: readonly [string, string][] = [['cliente', 'Clientes'], ['operador', 'Operadores'], ['gerente', 'Gerencia'], ['admin', 'Administración']];
const settle = <T>(result: PromiseSettledResult<T>): Load<T> =>
  result.status === 'fulfilled' ? { kind: 'ready', value: result.value } : { kind: 'error' };

/**
 * `/admin/inicio`: qué espera una respuesta de Administración, cómo va la operación y las altas frecuentes.
 * Cada fuente se consulta por separado: si una falla, las demás se muestran igual.
 */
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
  readonly openTickets = signal<Load<number>>({ kind: 'loading' });
  readonly fleet = signal<Load<Fleet>>({ kind: 'loading' });
  readonly maintenance = signal<Load<Maintenance>>({ kind: 'loading' });
  readonly accounts = signal<Load<Accounts>>({ kind: 'loading' });
  readonly activity = signal<Load<Activity[]>>({ kind: 'loading' });
  /** Nombre de pila de la sesión; si falta, «Administrador». */
  readonly name = computed(() => this.sessions.session()?.usuario.nombre.trim().split(/\s+/)[0] || 'Administrador');
  readonly today = formatLongDate(Date.now());
  readonly icons = { chevron: chevronForwardOutline, add: addOutline, map: mapOutline };
  /** Altas frecuentes: abren directamente el formulario de creación. */
  readonly quickActions = [
    { label: 'Programar viaje', icon: timeOutline, link: '/admin/viajes' },
    { label: 'Registrar usuario', icon: peopleOutline, link: '/admin/usuarios' },
    { label: 'Nuevo tablero', icon: gridOutline, link: '/admin/tableros' },
  ];

  readonly tripCounts = computed(() => {
    const state = this.trips();
    if (state.kind !== 'ready') return null;
    const count = (status: Trip['estado']) => state.value.filter(trip => trip.estado === status).length;
    return { enRuta: count('en_ruta'), programados: count('programado'), retrasados: count('retrasado') };
  });

  readonly boardSummary = computed(() => {
    const boards = this.boards.boards();
    const count = (status: 'draft' | 'changed') => boards.filter(board => this.boards.status(board) === status).length;
    const drafts = count('draft');
    const changed = count('changed');
    return { total: boards.length, published: boards.length - drafts, drafts, changed };
  });

  /** Llegadas pendientes: viajes sin finalizar con llegada estimada, la más cercana (o la más atrasada) primero. */
  readonly arrivals = computed(() => {
    const state = this.trips();
    if (state.kind !== 'ready') return null;
    return state.value
      .filter(trip => trip.estado !== 'finalizado')
      .map(trip => ({ trip, time: Date.parse(trip.fechas?.llegadaEstimada ?? '') }))
      .filter(item => Number.isFinite(item.time))
      .sort((a, b) => a.time - b.time)
      .slice(0, arrivalsLimit)
      .map(({ trip, time }) => ({
        code: trip.codigo, route: tripRoute(trip), vessel: trip.buqueId?.nombre ?? 'Buque por asignar',
        date: etaFormat.format(time), status: trip.estado, label: tripStatusLabels[trip.estado] ?? 'Por confirmar',
      }));
  });

  /** Lista única de pendientes, de lo más urgente a lo menos. */
  readonly tasks = computed<Task[]>(() => {
    const tasks: Task[] = [];
    const trips = this.trips();
    if (trips.kind === 'ready') {
      const delayed = trips.value.filter(trip => trip.estado === 'retrasado');
      for (const trip of delayed.slice(0, delayedLimit)) {
        tasks.push({
          key: 'trip-' + trip.codigo, tone: 'danger', icon: boatOutline, title: `Viaje ${trip.codigo} con retraso`,
          detail: `${tripRoute(trip)} · llegada prevista ${this.eta(trip.fechas?.llegadaEstimada)}`,
          link: '/admin/viajes', query: { estado: 'retrasado', q: trip.codigo }, action: 'Revisar viaje',
        });
      }
      if (delayed.length > delayedLimit) {
        tasks.push({
          key: 'trips-more', tone: 'danger', icon: boatOutline, title: `${delayed.length - delayedLimit} viajes retrasados más`,
          detail: 'Actualiza su estado o su llegada estimada.', link: '/admin/viajes', query: { estado: 'retrasado' }, action: 'Ver todos',
        });
      }
    }
    const maintenance = this.maintenance();
    if (maintenance.kind === 'ready' && maintenance.value.overdue) {
      tasks.push({
        key: 'maintenance', tone: 'danger', icon: constructOutline,
        title: plural(maintenance.value.overdue, 'mantenimiento vencido', 'mantenimientos vencidos'),
        detail: 'Su fecha programada ya pasó: complétalos o reprográmalos.', link: '/admin/mantenimientos', query: { situacion: 'vencido' }, action: 'Revisar',
      });
    }
    const quotes = this.pendingQuotes();
    if (quotes.kind === 'ready' && quotes.value) {
      tasks.push({
        key: 'quotes', tone: 'pending', icon: documentTextOutline, title: plural(quotes.value, 'cotización por responder', 'cotizaciones por responder'),
        detail: 'Los clientes esperan un precio o una respuesta.', link: '/admin/cotizaciones', action: 'Responder',
      });
    }
    const tickets = this.openTickets();
    if (tickets.kind === 'ready' && tickets.value) {
      tasks.push({
        key: 'tickets', tone: 'pending', icon: chatbubblesOutline, title: plural(tickets.value, 'solicitud de soporte abierta', 'solicitudes de soporte abiertas'),
        detail: 'Responde y cambia su estado.', link: '/admin/soporte', action: 'Atender',
      });
    }
    const changed = this.boardSummary().changed;
    if (changed) {
      tasks.push({
        key: 'boards', tone: 'info', icon: gridOutline, title: plural(changed, 'tablero con cambios sin publicar', 'tableros con cambios sin publicar'),
        detail: 'Gerencia sigue viendo la versión anterior.', link: '/admin/tableros', action: 'Revisar',
      });
    }
    return tasks;
  });
  readonly loadingTasks = computed(() => [this.trips(), this.pendingQuotes(), this.openTickets(), this.maintenance()]
    .some(item => item.kind === 'loading'));
  readonly failed = computed(() => [this.trips(), this.pendingQuotes(), this.openTickets(), this.fleet(), this.maintenance(), this.accounts(), this.activity()]
    .some(item => item.kind === 'error'));
  /** Frase de estado bajo el saludo. */
  readonly summary = computed(() => {
    if (this.loadingTasks()) return 'Revisando la operación…';
    const urgent = this.tasks().length;
    return urgent ? `Tienes ${plural(urgent, 'asunto', 'asuntos')} por atender.` : 'Todo al día: no hay asuntos urgentes.';
  });

  constructor() {
    effect(() => {
      this.sessions.session();
      this.boards.ensureLoaded();
    });
    effect(onCleanup => {
      this.retry();
      const token = this.sessions.session()?.accessToken;
      for (const state of [this.trips, this.pendingQuotes, this.openTickets]) state.set({ kind: 'loading' });
      this.fleet.set({ kind: 'loading' });
      this.maintenance.set({ kind: 'loading' });
      this.accounts.set({ kind: 'loading' });
      this.activity.set({ kind: 'loading' });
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
    return Number.isFinite(time) ? etaFormat.format(time) : 'sin fecha';
  }

  private async load(token: string, signal: AbortSignal): Promise<void> {
    // Las cuentas se leen una vez: dan el resumen de accesos y el nombre de quien aparece en la actividad.
    const users = this.read('auth/usuarios', token, signal);
    const [trips, quotes, tickets, fleet, maintenance, accounts, activity] = await Promise.allSettled([
      loadTrips(token, signal),
      this.countWhere('cotizaciones', ['pendiente'], token, signal),
      this.countWhere('soporte', ['abierto', 'en_proceso'], token, signal),
      this.loadFleet(token, signal),
      this.loadMaintenance(token, signal),
      users.then(readAccounts),
      this.loadActivity(users, token, signal),
    ]);
    if (signal.aborted) return;
    this.trips.set(settle(trips));
    this.pendingQuotes.set(settle(quotes));
    this.openTickets.set(settle(tickets));
    this.fleet.set(settle(fleet));
    this.maintenance.set(settle(maintenance));
    this.accounts.set(settle(accounts));
    this.activity.set(settle(activity));
  }

  private async loadMaintenance(token: string, signal: AbortSignal): Promise<Maintenance> {
    const data = await this.read('mantenimientos', token, signal);
    if (!Array.isArray(data)) throw new Error('Invalid maintenance');
    const now = Date.now();
    const pending = data.filter((item): item is Mantenimiento => isRecord(item) && item['estado'] === 'pendiente');
    const thisWeek = pending.filter(item => {
      const time = Date.parse(item.fechas?.programada ?? '');
      return Number.isFinite(time) && time >= now && daysFromToday(time, now) <= 7;
    }).length;
    return { overdue: pending.filter(item => situacion(item, now) === 'vencido').length, thisWeek };
  }

  /** Últimos eventos de auditoría con el nombre de la cuenta; si la lista de cuentas falla, se muestra el correo o el ID. */
  private async loadActivity(users: Promise<unknown>, token: string, signal: AbortSignal): Promise<Activity[]> {
    const [data, accounts] = await Promise.all([this.read(`auth/auditoria?limite=${activityLimit}`, token, signal), users.catch(() => null)]);
    if (!Array.isArray(data)) throw new Error('Invalid audit');
    const names = userNames(accounts);
    return data.filter(isRecord).slice(0, activityLimit).map((row, index) => {
      const time = Date.parse(String(row['fecha'] ?? row['timestamp'] ?? ''));
      const id = String(row['usuarioId'] ?? '');
      const day = Number.isFinite(time) ? relativeDay(time) : '';
      return {
        key: `${index}-${row['accion']}-${time}`,
        action: auditAction(row['accion']),
        who: names.get(id) ?? (id || 'Sistema'),
        when: !day ? 'Sin fecha' : day === 'hoy' ? `Hoy, ${formatTime(time)}` : day === 'ayer' ? `Ayer, ${formatTime(time)}` : formatDate(time),
      };
    });
  }

  private async read(path: string, token: string, signal: AbortSignal): Promise<unknown> {
    const response = await webRequest(path, { token, signal });
    if (!response.ok) throw new Error(`${path} request failed`);
    return readWebData(response);
  }

  /** Cuántos registros de una lista están en alguno de los estados dados. */
  private async countWhere(path: string, states: readonly string[], token: string, signal: AbortSignal): Promise<number> {
    const data = await this.read(path, token, signal);
    if (!Array.isArray(data)) throw new Error(`Invalid ${path}`);
    return data.filter(item => isRecord(item) && states.includes(String(item['estado']))).length;
  }

  private async loadFleet(token: string, signal: AbortSignal): Promise<Fleet> {
    const data = await this.read('buques/resumen-flota', token, signal);
    if (!isRecord(data) || typeof data['flotaTotal'] !== 'number') throw new Error('Invalid fleet');
    const number = (key: string) => typeof data[key] === 'number' ? data[key] : 0;
    return { total: data['flotaTotal'], enMantenimiento: number('enMantenimiento'), inactivos: number('inactivos') };
  }
}

function readAccounts(data: unknown): Accounts {
  if (!Array.isArray(data)) throw new Error('Invalid accounts');
  const accounts = data.filter(isRecord);
  return {
    total: accounts.length,
    suspended: accounts.filter(account => account['activo'] === false).length,
    roles: roleLabels.map(([role, label]) => ({ role, label, count: accounts.filter(account => account['rol'] === role).length })),
  };
}
