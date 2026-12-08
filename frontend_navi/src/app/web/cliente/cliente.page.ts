import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowForward, notificationsOutline } from 'ionicons/icons';
import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { webRequest } from '../shared/api/web-api';
import { WebChartComponent, type ChartPoint } from '../shared/charts/web-chart.component';
import { WebSessionService } from '../acceso/web-session.service';
import { DetalleEnvioComponent, type DetalleEnvio } from './detalle-envio.component';
import { MisEnviosComponent, shipmentDate, shipmentRoute, shipmentState, type EnvioWeb } from './mis-envios.component';

interface Resumen {
  totalContenedores: number;
  enCurso: number;
  completados: number;
  cargaDestacada: EnvioWeb | null;
}

interface Aviso {
  id: string;
  tipo?: string;
  titulo: string;
  mensaje: string;
  fecha: string;
  leida: boolean;
}

interface QuoteSummary { _id: string; estado: 'pendiente' | 'aprobada' | 'rechazada'; createdAt: string; }
interface ResumenVista extends Resumen { cargas: EnvioWeb[]; avisos: Aviso[]; cotizaciones: QuoteSummary[]; }

type Vista =
  | { tipo: 'resumen'; data: ResumenVista }
  | { tipo: 'envios'; data: EnvioWeb[] }
  | { tipo: 'detalle'; data: DetalleEnvio }
  | { tipo: 'notificaciones'; data: Aviso[] };

@Component({
  selector: 'app-portal-cliente',
  templateUrl: './cliente.page.html',
  styleUrl: './cliente.page.scss',
  imports: [WebSkeletonComponent, WebChartComponent, DatePipe, DetalleEnvioComponent, IonIcon, MisEnviosComponent, RouterLink],
})
export class ClientePage {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly retry = signal(0);

  readonly seccion = input<Vista['tipo']>('resumen');
  readonly id = input('');
  readonly vista = signal<Vista | null>(null);
  readonly error = signal('');
  readonly partialWarning = signal('');
  readonly ready = computed(() => this.vista() !== null || !!this.error());
  readonly avisoError = signal('');
  readonly pendingAviso = signal<string | null>(null);
  readonly markingAll = signal(false);
  readonly onlyUnread = signal(false);
  readonly shipmentDate = shipmentDate;
  readonly shipmentRoute = shipmentRoute;
  readonly shipmentState = shipmentState;
  readonly icons = { arrowForward, notificationsOutline };
  quoteFromNotice(notice: Aviso): string | null {
    return notice.tipo === 'sistema' && /^Cotización (aprobada|rechazada)$/u.test(notice.titulo)
      && /^[a-f\d]{24}$/i.test(notice.id) ? notice.id : null;
  }
  readonly notifications = computed(() => {
    const view = this.vista();
    return view?.tipo === 'notificaciones' ? view.data : [];
  });

  summaryPoints(summary: ResumenVista): ChartPoint[] {
    return [
      { label: 'En curso', value: summary.enCurso },
      { label: 'Completados', value: summary.completados },
    ];
  }

  upcoming(summary: ResumenVista): EnvioWeb[] {
    const now = Date.now();
    const featuredId = summary.cargaDestacada?.id;
    return summary.cargas.filter(item => item.id !== featuredId && item.viaje.estado !== 'finalizado'
      && (shipmentDate(item.viaje.llegadaEstimada) ?? 0) >= now)
      .sort((a, b) => (shipmentDate(a.viaje.llegadaEstimada) ?? 0) - (shipmentDate(b.viaje.llegadaEstimada) ?? 0))
      .slice(0, 3);
  }

  pendingQuotes(summary: ResumenVista): number {
    return summary.cotizaciones.filter(item => item.estado === 'pendiente').length;
  }
  readonly unread = computed(() => this.notifications().filter((item) => !item.leida));
  readonly cargas = computed(() => {
    const view = this.vista();
    return view?.tipo === 'envios' ? view.data : null;
  });

  constructor() {
    effect((onCleanup) => {
      const section = this.seccion();
      const id = this.id();
      const active = this.session.session();
      this.retry();
      this.vista.set(null);
      this.error.set('');
      this.partialWarning.set('');
      this.avisoError.set('');
      if (!active) return;

      const request = new AbortController();
      onCleanup(() => request.abort());
      void this.load(section, id, active.accessToken, request.signal).then(
        (view) => { if (!request.signal.aborted) this.vista.set(view); },
        (error: unknown) => {
          if (!request.signal.aborted) this.error.set(this.message(error));
        },
      );
    });
  }

  reload(): void {
    this.retry.update((attempt) => attempt + 1);
  }

  async leer(aviso: Aviso): Promise<void> {
    const active = this.session.session();
    if (!active || aviso.leida || this.pendingAviso()) return;

    this.pendingAviso.set(aviso.id);
    this.avisoError.set('');
    try {
      await this.api(`notificaciones/${encodeURIComponent(aviso.id)}/leer`, active.accessToken, undefined, 'PATCH');
      if (this.session.session()?.accessToken !== active.accessToken) return;
      this.vista.update((current) => current?.tipo === 'notificaciones'
        ? { tipo: 'notificaciones', data: current.data.map((item) => item.id === aviso.id ? { ...item, leida: true } : item) }
        : current);
    } catch (error) {
      if (this.seccion() === 'notificaciones' && this.session.session()?.accessToken === active.accessToken) {
        this.avisoError.set(this.message(error));
      }
    } finally {
      this.pendingAviso.set(null);
    }
  }

  async leerTodas(): Promise<void> {
    const active = this.session.session();
    if (!active || !this.unread().length || this.markingAll() || this.pendingAviso()) return;

    this.markingAll.set(true);
    this.avisoError.set('');
    try {
      await this.api('notificaciones/leer-todas', active.accessToken, undefined, 'PATCH');
      if (this.session.session()?.accessToken !== active.accessToken) return;
      this.vista.update((current) => current?.tipo === 'notificaciones'
        ? { tipo: 'notificaciones', data: current.data.map((item) => ({ ...item, leida: true })) }
        : current);
    } catch (error) {
      if (this.seccion() === 'notificaciones' && this.session.session()?.accessToken === active.accessToken) {
        this.avisoError.set(this.message(error));
      }
    } finally {
      this.markingAll.set(false);
    }
  }

  private async load(section: Vista['tipo'], id: string, token: string, signal: AbortSignal): Promise<Vista> {
    switch (section) {
      case 'resumen': {
        const [summaryResult, cargasResult, avisosResult, cotizacionesResult] = await Promise.allSettled([
          this.api<Resumen>('resumen-cliente', token, signal),
          this.api<EnvioWeb[]>('mis-cargas', token, signal),
          this.api<Aviso[]>('notificaciones', token, signal),
          this.data<QuoteSummary[]>('cotizaciones/mias', token, signal),
        ]);
        if (summaryResult.status === 'rejected') {
          throw summaryResult.reason;
        }
        const failedSections: string[] = [];
        const cargas = cargasResult.status === 'fulfilled' ? cargasResult.value : (failedSections.push('envíos'), []);
        const avisos = avisosResult.status === 'fulfilled' ? avisosResult.value : (failedSections.push('notificaciones'), []);
        const cotizaciones = cotizacionesResult.status === 'fulfilled'
          ? cotizacionesResult.value
          : (failedSections.push('cotizaciones'), []);
        if (failedSections.length && !signal.aborted) {
          this.partialWarning.set(
            `No se pudieron cargar algunas secciones (${failedSections.join(', ')}). Mostrando la información disponible.`,
          );
        }
        return { tipo: section, data: { ...summaryResult.value, cargas, avisos, cotizaciones } };
      }
      case 'envios': return { tipo: section, data: await this.api<EnvioWeb[]>('mis-cargas', token, signal) };
      case 'detalle': return { tipo: section, data: await this.api<DetalleEnvio>(encodeURIComponent(id), token, signal) };
      case 'notificaciones': return { tipo: section, data: await this.api<Aviso[]>('notificaciones', token, signal) };
    }
  }

  private async api<T>(path: string, token: string, signal?: AbortSignal, method = 'GET'): Promise<T> {
    return this.data<T>(`cargas/${path}`, token, signal, method);
  }

  private async data<T>(path: string, token: string, signal?: AbortSignal, method = 'GET'): Promise<T> {
    const response = await webRequest(path, { method, token, signal });

    if (response.status === 401) {
      if (this.session.expire(token)) {
        void this.router.navigate(['/servicios'], {
          queryParams: { acceso: 'login', destino: this.router.url },
          replaceUrl: true,
        });
      }
      throw new Error('La sesión venció. Vuelve a ingresar.');
    }
    if (response.status === 403 || response.status === 404) {
      throw new Error('Este registro no está disponible para tu cuenta.');
    }
    if (!response.ok) throw new Error('No pudimos completar la consulta. Vuelve a intentar.');
    return ((await response.json()) as { data: T }).data;
  }

  private message(error: unknown): string {
    return error instanceof Error && !(error instanceof TypeError || error instanceof DOMException)
      ? error.message
      : 'No pudimos conectar con el servicio. Intenta de nuevo.';
  }
}
