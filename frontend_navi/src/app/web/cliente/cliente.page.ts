import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { webRequest } from '../shared/api/web-api';
import { AvisosPendientes } from './avisos-pendientes.service';
import { ClienteAvisosComponent, type Aviso } from './avisos/cliente-avisos.component';
import type { EnvioWeb } from './envio';
import { ClienteInicioComponent, type ResumenVista } from './inicio/cliente-inicio.component';
import { WebSessionService } from '../acceso/web-session.service';
import { DetalleEnvioComponent, type DetalleEnvio } from './detalle-envio.component';
import { MisEnviosComponent } from './mis-envios.component';

type Resumen = Omit<ResumenVista, 'cargas' | 'avisos' | 'cotizaciones'>;

type Vista =
  | { tipo: 'resumen'; data: ResumenVista }
  | { tipo: 'envios'; data: EnvioWeb[] }
  | { tipo: 'detalle'; data: DetalleEnvio }
  | { tipo: 'notificaciones'; data: Aviso[] };

@Component({
  selector: 'app-portal-cliente',
  templateUrl: './cliente.page.html',
  imports: [ClienteAvisosComponent, ClienteInicioComponent, DetalleEnvioComponent, MisEnviosComponent, RouterLink, WebSkeletonComponent],
})
export class ClientePage {
  private readonly session = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly pending = inject(AvisosPendientes);
  private readonly retry = signal(0);

  readonly seccion = input<Vista['tipo']>('resumen');
  readonly id = input('');
  readonly vista = signal<Vista | null>(null);
  readonly error = signal('');
  /** 403/404: el registro no existe o no es de esta cuenta; reintentar no ayuda. */
  readonly noDisponible = signal(false);
  readonly partialWarning = signal('');
  readonly ready = computed(() => this.vista() !== null || !!this.error());
  readonly avisoError = signal('');
  readonly pendingAviso = signal<string | null>(null);
  readonly markingAll = signal(false);
  readonly notifications = computed(() => {
    const view = this.vista();
    return view?.tipo === 'notificaciones' ? view.data : [];
  });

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
      this.noDisponible.set(false);
      this.partialWarning.set('');
      this.avisoError.set('');
      if (!active) return;

      const request = new AbortController();
      onCleanup(() => request.abort());
      void this.load(section, id, active.accessToken, request.signal).then(
        (view) => { if (!request.signal.aborted) this.show(view); },
        (error: unknown) => {
          if (request.signal.aborted) return;
          this.noDisponible.set(error instanceof RegistroNoDisponible);
          this.error.set(this.message(error));
        },
      );
    });
  }

  /** Publica la vista y pone al día la campana con los avisos recién consultados. */
  private show(view: Vista): void {
    this.vista.set(view);
    const notices = view.tipo === 'notificaciones' ? view.data : view.tipo === 'resumen' ? view.data.avisos : null;
    if (notices) this.pending.count.set(notices.filter((item) => !item.leida).length);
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
      this.pending.count.update((count) => Math.max(0, count - 1));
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
      this.pending.count.set(0);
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
          this.data<ResumenVista['cotizaciones']>('cotizaciones/mias', token, signal),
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
            `No pudimos cargar: ${failedSections.join(', ')}. El resto de la información está al día.`,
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
      throw new RegistroNoDisponible();
    }
    if (!response.ok) throw new Error('No pudimos completar la consulta. Inténtalo de nuevo.');
    return ((await response.json()) as { data: T }).data;
  }

  private message(error: unknown): string {
    return error instanceof Error && !(error instanceof TypeError || error instanceof DOMException)
      ? error.message
      : 'No pudimos conectar con el servicio. Inténtalo de nuevo.';
  }
}

class RegistroNoDisponible extends Error {
  constructor() {
    super('El código no existe o no pertenece a tu cuenta.');
  }
}
