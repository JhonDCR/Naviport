import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { DialogCloseComponent } from '../ui/dialog-close.component';

type TipoMantenimiento = 'preventivo' | 'correctivo';
type EstadoMantenimiento = 'pendiente' | 'completado';

interface PopulatedBuque {
  _id?: string;
  id?: string;
  nombre?: string;
  imo?: string;
}

interface MantenimientoItem {
  _id: string;
  buqueId?: PopulatedBuque | string;
  tipo: TipoMantenimiento;
  descripcion?: string;
  costoUSD?: number;
  responsable?: string;
  fechas?: {
    programada?: string;
    real?: string;
  };
  estado: EstadoMantenimiento;
}

interface BuqueOption {
  id: string;
  label: string;
}

interface MaintenanceFormState {
  buqueId: string;
  tipo: TipoMantenimiento;
  descripcion: string;
  costoUSD: string;
  responsable: string;
  fechaProgramada: string;
  estado: EstadoMantenimiento;
  fechaReal: string;
}

function emptyForm(): MaintenanceFormState {
  return {
    buqueId: '',
    tipo: 'preventivo',
    descripcion: '',
    costoUSD: '',
    responsable: '',
    fechaProgramada: '',
    estado: 'pendiente',
    fechaReal: '',
  };
}

function extractId(ref: unknown): string {
  if (typeof ref === 'string') return ref;
  if (isRecord(ref)) {
    if (typeof ref['_id'] === 'string') return ref['_id'];
    if (typeof ref['id'] === 'string') return ref['id'];
  }
  return '';
}

function toDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const time = Date.parse(iso);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 16) : '';
}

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
  selector: 'app-web-mantenimientos',
  imports: [ActionButtonComponent, CurrencyPipe, DatePipe, DialogCloseComponent, WebSkeletonComponent],
  templateUrl: './web-mantenimientos.page.html',
  styleUrl: './web-mantenimientos.page.scss',
})
export class WebMantenimientosPage {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();

  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('maintDialog');
  private readonly reloadTrigger = signal(0);

  readonly session = this.sessions.session;
  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  readonly items = signal<MantenimientoItem[]>([]);
  readonly buques = signal<BuqueOption[]>([]);

  readonly statusFilter = signal<'' | EstadoMantenimiento>('');
  readonly search = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly pendingId = signal('');
  readonly error = signal('');
  readonly notice = signal('');
  readonly formError = signal('');

  readonly editing = signal<MantenimientoItem | null>(null);
  readonly deleting = signal<MantenimientoItem | null>(null);
  readonly form = signal<MaintenanceFormState>(emptyForm());

  readonly filtered = computed(() => {
    const status = this.statusFilter();
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return this.items().filter((item) => {
      if (status && item.estado !== status) return false;
      if (!query) return true;
      const hay = [
        this.buqueLabel(item),
        item.tipo,
        item.descripcion ?? '',
        item.responsable ?? '',
        item.estado,
      ].join(' ').toLocaleLowerCase('es-EC');
      return hay.includes(query);
    });
  });

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());

    effect((onCleanup) => {
      const account = this.session();
      const role = account?.usuario.rol;
      this.reloadTrigger();

      if (!account || (role !== 'admin' && role !== 'gerente')) {
        this.items.set([]);
        this.buques.set([]);
        this.loading.set(false);
        this.error.set('Inicia sesión como administrador o gerente para gestionar mantenimientos.');
        return;
      }

      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.loading.set(true);
      this.error.set('');
      void this.loadAll(account.accessToken, role === 'admin', controller.signal);
    });
  }

  reload(): void {
    this.reloadTrigger.update((value) => value + 1);
  }

  buqueLabel(item: MantenimientoItem): string {
    const b = item.buqueId;
    if (!b) return 'Buque no asignado';
    if (typeof b === 'string') return b;
    return b.imo ? `${b.nombre ?? 'Buque'} (${b.imo})` : (b.nombre ?? extractId(b));
  }

  isOverdue(item: MantenimientoItem): boolean {
    if (item.estado === 'completado') return false;
    const scheduled = item.fechas?.programada ? Date.parse(item.fechas.programada) : NaN;
    return Number.isFinite(scheduled) && scheduled < Date.now();
  }

  updateField<K extends keyof MaintenanceFormState>(key: K, value: MaintenanceFormState[K]): void {
    this.form.update((current) => ({ ...current, [key]: value }));
    this.formError.set('');
  }

  openCreate(): void {
    if (!this.isAdmin()) return;
    this.editing.set(null);
    this.deleting.set(null);
    this.formError.set('');
    this.form.set(emptyForm());
    afterNextRender(() => this.dialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  openEdit(item: MantenimientoItem): void {
    this.editing.set(item);
    this.deleting.set(null);
    this.formError.set('');
    this.form.set({
      buqueId: extractId(item.buqueId),
      tipo: item.tipo,
      descripcion: item.descripcion ?? '',
      costoUSD: item.costoUSD !== undefined ? String(item.costoUSD) : '',
      responsable: item.responsable ?? '',
      fechaProgramada: toDatetimeLocal(item.fechas?.programada),
      estado: item.estado,
      fechaReal: toDatetimeLocal(item.fechas?.real),
    });
    afterNextRender(() => this.dialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  openDelete(item: MantenimientoItem): void {
    if (!this.isAdmin()) return;
    this.deleting.set(item);
    this.editing.set(null);
    this.formError.set('');
    afterNextRender(() => this.dialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  closeDialog(): void {
    if (!this.busy()) this.dialog()?.nativeElement.close();
  }

  onDialogClosed(): void {
    this.editing.set(null);
    this.deleting.set(null);
    this.formError.set('');
  }

  async submit(): Promise<void> {
    const account = this.session();
    if (!account || this.busy()) return;

    const toDelete = this.deleting();
    if (toDelete) {
      await this.confirmDelete(toDelete, account.accessToken);
      return;
    }

    const editing = this.editing();
    const values = this.form();

    if (!editing && !values.buqueId) {
      this.formError.set('Selecciona el buque para programar el mantenimiento.');
      return;
    }
    if (!values.fechaProgramada) {
      this.formError.set('Indica la fecha programada del mantenimiento.');
      return;
    }
    const scheduledMs = Date.parse(values.fechaProgramada + 'Z');
    if (!Number.isFinite(scheduledMs)) {
      this.formError.set('La fecha programada no es válida.');
      return;
    }

    const body: Record<string, unknown> = {
      tipo: values.tipo,
      fechaProgramada: new Date(scheduledMs).toISOString(),
    };

    if (!editing) {
      body['buqueId'] = values.buqueId;
    } else {
      body['estado'] = values.estado;
      if (values.fechaReal) {
        const realMs = Date.parse(values.fechaReal + 'Z');
        if (!Number.isFinite(realMs)) {
          this.formError.set('La fecha real de finalización no es válida.');
          return;
        }
        body['fechaReal'] = new Date(realMs).toISOString();
      }
    }

    if (values.descripcion.trim()) body['descripcion'] = values.descripcion.trim();
    if (values.responsable.trim()) body['responsable'] = values.responsable.trim();
    if (values.costoUSD.trim() !== '') {
      const cost = Number(values.costoUSD);
      if (!Number.isFinite(cost) || cost < 0) {
        this.formError.set('El costo USD debe ser un número mayor o igual a cero.');
        return;
      }
      body['costoUSD'] = cost;
    }

    this.busy.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const path = editing ? `mantenimientos/${encodeURIComponent(editing._id)}` : 'mantenimientos';
      const response = await webRequest(path, {
        token: account.accessToken,
        method: editing ? 'PATCH' : 'POST',
        body,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo guardar el mantenimiento.'));
      }
      this.dialog()?.nativeElement.close();
      this.notice.set(editing ? 'Mantenimiento actualizado.' : 'Mantenimiento programado.');
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No se pudo guardar el mantenimiento.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  async toggleEstado(item: MantenimientoItem): Promise<void> {
    const account = this.session();
    if (!account || this.pendingId()) return;

    const nextEstado: EstadoMantenimiento = item.estado === 'completado' ? 'pendiente' : 'completado';
    const body: Record<string, unknown> = { estado: nextEstado };
    if (nextEstado === 'completado') {
      body['fechaReal'] = new Date().toISOString();
    }

    this.pendingId.set(item._id);
    this.error.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`mantenimientos/${encodeURIComponent(item._id)}/estado`, {
        token: account.accessToken,
        method: 'PATCH',
        body,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo actualizar el estado del mantenimiento.'));
      }
      const updated = await readWebData(response);
      if (isRecord(updated) && typeof updated['_id'] === 'string') {
        this.items.update((list) =>
          list.map((row) => (row._id === item._id ? (updated as unknown as MantenimientoItem) : row)),
        );
      } else {
        this.reload();
      }
      this.notice.set(nextEstado === 'completado' ? 'Mantenimiento marcado como completado.' : 'Mantenimiento reabierto como pendiente.');
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.error.set(err instanceof Error ? err.message : 'Error al actualizar el estado.');
      }
    } finally {
      this.pendingId.set('');
    }
  }

  private async confirmDelete(item: MantenimientoItem, token: string): Promise<void> {
    this.busy.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`mantenimientos/${encodeURIComponent(item._id)}`, {
        token,
        method: 'DELETE',
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo eliminar el mantenimiento.'));
      }
      this.dialog()?.nativeElement.close();
      this.notice.set('Registro de mantenimiento eliminado.');
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No se pudo eliminar el registro.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async loadAll(token: string, loadShips: boolean, signal: AbortSignal): Promise<void> {
    try {
      const [maintRes, shipsRes] = await Promise.all([
        webRequest('mantenimientos', { token, signal }),
        loadShips ? webRequest('buques', { token, signal }) : Promise.resolve(null),
      ]);
      if (signal.aborted) return;

      if (maintRes.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!maintRes.ok) throw new Error();
      const data = await readWebData(maintRes);
      if (!Array.isArray(data)) throw new Error();
      this.items.set(data as MantenimientoItem[]);

      if (shipsRes?.ok) {
        const rawShips = await readWebData(shipsRes);
        if (Array.isArray(rawShips)) {
          const parsed = rawShips.filter(isRecord).flatMap((ship) => {
            const id = extractId(ship);
            const nombre = typeof ship['nombre'] === 'string' ? ship['nombre'] : '';
            const imo = typeof ship['imo'] === 'string' ? ship['imo'] : '';
            if (!id || !nombre) return [];
            return [{ id, label: imo ? `${nombre} (${imo})` : nombre }];
          });
          this.buques.set(parsed);
        }
      }
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar los mantenimientos de flota.');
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
