import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { DialogCloseComponent } from '../ui/dialog-close.component';

type TabKind = 'incidentes' | 'escaner' | 'turnos';
type EstadoIncidente = 'abierto' | 'en_revision' | 'resuelto';
type EstadoSello = 'ok' | 'sello_roto' | 'averia';

interface PopulatedRef {
  _id?: string;
  id?: string;
  codigo?: string;
  nombre?: string;
  imo?: string;
  correo?: string;
}

interface IncidenteItem {
  _id: string;
  viajeId?: PopulatedRef | string;
  buqueId?: PopulatedRef | string;
  operadorId?: PopulatedRef | string;
  codigoContenedor?: string;
  tipo: string;
  descripcion: string;
  gravedad: string;
  estado: EstadoIncidente;
  fecha: string;
  fechaResolucion?: string;
  evidenciaImagen?: { rutaArchivo?: string } | null;
}

interface ScanRecord {
  id: string;
  codigoLeido: string;
  buqueNombre: string;
  observaciones?: string | null;
  rutaArchivo?: string | null;
  dañosDetectados?: boolean;
  confianza: number;
  estadoSello: EstadoSello;
  estadoVerificacion: string;
  fecha: string;
  tiempoRelativo?: string;
}

interface TurnoRecord {
  _id: string;
  operadorId?: PopulatedRef | string;
  tipoTurno?: string;
  horarioAsignado?: string;
  fechaInicio: string;
  fechaFin?: string;
  estado: 'activo' | 'finalizado';
  escaneosRealizados?: number;
  incidentesReportados?: number;
  observacionesCierre?: string;
}

const incidentLabels: Record<EstadoIncidente, string> = {
  abierto: 'Abierto',
  en_revision: 'En revisión',
  resuelto: 'Resuelto',
};

const sealLabels: Record<EstadoSello, string> = {
  ok: 'OK (Intacto)',
  sello_roto: 'Sello roto',
  averia: 'Avería',
};

function apiErrorMessage(payload: unknown, fallback: string): string {
  if (!isRecord(payload)) return fallback;
  const msg = payload['message'];
  if (typeof msg === 'string' && msg.trim()) return msg;
  if (Array.isArray(msg)) {
    const joined = msg.filter((item): item is string => typeof item === 'string').join(' ');
    if (joined) return joined;
  }
  return fallback;
}

@Component({
  selector: 'app-web-incidentes',
  imports: [ActionButtonComponent, DatePipe, DialogCloseComponent, WebSkeletonComponent],
  templateUrl: './web-incidentes.page.html',
  styleUrl: './web-incidentes.page.scss',
})
export class WebIncidentesPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();

  private readonly detailDialog = viewChild<ElementRef<HTMLDialogElement>>('detailDialog');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly reloadTrigger = signal(0);

  readonly session = this.sessions.session;
  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  readonly activeTab = signal<TabKind>('incidentes');

  readonly incidentFilter = signal<'' | EstadoIncidente>('');
  readonly sealFilter = signal<'' | EstadoSello>('');

  readonly incidentes = signal<IncidenteItem[]>([]);
  readonly scans = signal<ScanRecord[]>([]);
  readonly turnos = signal<TurnoRecord[]>([]);

  readonly loading = signal(true);
  readonly error = signal('');
  readonly notice = signal('');
  readonly pendingId = signal('');

  readonly detailLoading = signal(false);
  readonly detailError = signal('');
  readonly selectedIncident = signal<IncidenteItem | null>(null);
  readonly deletingIncident = signal<IncidenteItem | null>(null);

  readonly incidentLabels = incidentLabels;
  readonly sealLabels = sealLabels;
  readonly incidentStates: readonly EstadoIncidente[] = ['abierto', 'en_revision', 'resuelto'];
  readonly sealStates: readonly EstadoSello[] = ['ok', 'sello_roto', 'averia'];

  readonly assetBaseUrl = environment.webApiBaseUrl.replace(/\/api\/v1\/?$/u, '');

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());

    effect((onCleanup) => {
      const account = this.session();
      const role = account?.usuario.rol;
      const tab = this.activeTab();
      const incState = this.incidentFilter();
      const sealState = this.sealFilter();
      this.reloadTrigger();

      if (!account || (role !== 'admin' && role !== 'gerente')) {
        this.incidentes.set([]);
        this.scans.set([]);
        this.turnos.set([]);
        this.loading.set(false);
        this.error.set('Inicia sesión como administrador o gerente para consultar esta sección.');
        return;
      }

      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.loading.set(true);
      this.error.set('');
      void this.loadTab(tab, account.accessToken, incState, sealState, controller.signal);
    });
  }

  selectTab(tab: TabKind): void {
    if (this.activeTab() === tab) return;
    this.notice.set('');
    this.error.set('');
    this.activeTab.set(tab);
  }

  reload(): void {
    this.reloadTrigger.update((value) => value + 1);
  }

  refLabel(ref: PopulatedRef | string | undefined, fallback = '—'): string {
    if (!ref) return fallback;
    if (typeof ref === 'string') return ref;
    return ref.nombre ?? ref.codigo ?? ref.correo ?? ref._id ?? fallback;
  }

  operatorLabel(ref: PopulatedRef | string | undefined): string {
    if (!ref) return 'Operador';
    if (typeof ref === 'string') return ref;
    if (ref.nombre && ref.correo) return `${ref.nombre} (${ref.correo})`;
    return ref.nombre ?? ref.correo ?? ref._id ?? 'Operador';
  }

  assetUrl(path?: string | null): string | null {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return `${this.assetBaseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  async openDetail(incident: IncidenteItem): Promise<void> {
    const account = this.session();
    if (!account) return;
    this.selectedIncident.set(incident);
    this.detailError.set('');
    this.detailLoading.set(true);
    afterNextRender(() => this.detailDialog()?.nativeElement.showModal(), { injector: this.injector });

    try {
      const response = await webRequest(`incidentes/${encodeURIComponent(incident._id)}`, {
        token: account.accessToken,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) throw new Error('No se pudo cargar el detalle actualizado del incidente.');
      const data = await readWebData(response);
      if (isRecord(data) && typeof data['_id'] === 'string') {
        this.selectedIncident.set(data as unknown as IncidenteItem);
      }
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.detailError.set(err instanceof Error ? err.message : 'Error al consultar el detalle.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.detailLoading.set(false);
    }
  }

  closeDetail(): void {
    this.detailDialog()?.nativeElement.close();
  }

  async changeStatus(incident: IncidenteItem, nextEstado: EstadoIncidente): Promise<void> {
    const account = this.session();
    if (!account || this.pendingId() || incident.estado === nextEstado) return;

    this.pendingId.set(incident._id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`incidentes/${encodeURIComponent(incident._id)}/estado`, {
        token: account.accessToken,
        method: 'PATCH',
        body: { estado: nextEstado },
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo cambiar el estado del incidente.'));
      }
      this.notice.set(`Estado actualizado a ${incidentLabels[nextEstado]}.`);
      this.reload();
      if (this.selectedIncident()?._id === incident._id) {
        this.selectedIncident.update((curr) => (curr ? { ...curr, estado: nextEstado } : curr));
      }
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.error.set(err instanceof Error ? err.message : 'Error al actualizar el estado.');
      }
    } finally {
      this.pendingId.set('');
    }
  }

  openDelete(incident: IncidenteItem): void {
    if (!this.isAdmin()) return;
    this.deletingIncident.set(incident);
    afterNextRender(() => this.deleteDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  closeDelete(): void {
    if (!this.pendingId()) this.deleteDialog()?.nativeElement.close();
  }

  async confirmDelete(): Promise<void> {
    const account = this.session();
    const target = this.deletingIncident();
    if (!account || !target || !this.isAdmin() || this.pendingId()) return;

    this.pendingId.set(target._id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`incidentes/${encodeURIComponent(target._id)}`, {
        token: account.accessToken,
        method: 'DELETE',
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo eliminar el incidente.'));
      }
      this.deleteDialog()?.nativeElement.close();
      this.deletingIncident.set(null);
      this.notice.set('Incidente eliminado.');
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.error.set(err instanceof Error ? err.message : 'No se pudo eliminar el incidente.');
      }
    } finally {
      this.pendingId.set('');
    }
  }

  private async loadTab(
    tab: TabKind,
    token: string,
    incState: string,
    sealState: string,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      let path = 'incidentes';
      if (tab === 'incidentes') {
        path = incState ? `incidentes?estado=${encodeURIComponent(incState)}` : 'incidentes';
      } else if (tab === 'escaner') {
        const params = new URLSearchParams({ limit: '50' });
        if (sealState) params.set('estado', sealState);
        path = `escaner/historial?${params.toString()}`;
      } else {
        path = 'auth/turnos';
      }

      const response = await webRequest(path, { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!Array.isArray(data)) throw new Error();

      if (tab === 'incidentes') this.incidentes.set(data as IncidenteItem[]);
      else if (tab === 'escaner') this.scans.set(data as ScanRecord[]);
      else this.turnos.set(data as TurnoRecord[]);
    } catch {
      if (!signal.aborted) {
        const label = tab === 'incidentes' ? 'incidentes' : tab === 'escaner' ? 'inspecciones de escáner' : 'turnos de operadores';
        this.error.set(`No pudimos consultar ${label}.`);
      }
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private handleUnauthorized(token: string): void {
    if (this.sessions.expire(token)) {
      void this.router.navigate(['/servicios'], {
        queryParams: { acceso: 'login', destino: this.router.url },
        replaceUrl: true,
      });
    }
  }
}
