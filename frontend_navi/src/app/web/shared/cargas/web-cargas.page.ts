import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { downloadFile } from '../ui/download-file';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';

type TipoCarga = 'Seco' | 'Refrigerado';
type EstadoAduana = 'pendiente' | 'declarado' | 'liberado';

interface PopulatedUser {
  _id?: string;
  id?: string;
  nombre?: string;
  correo?: string;
  rol?: string;
}

interface PopulatedViaje {
  _id?: string;
  id?: string;
  codigo?: string;
  estado?: string;
  buqueId?: { nombre?: string } | string;
  origenId?: { ciudad?: string; nombre?: string } | string;
  destinoId?: { ciudad?: string; nombre?: string } | string;
}

export interface TimelineEvent {
  estado: string;
  fecha: string;
  ubicacion: string;
  descripcion?: string;
  completado?: boolean;
}

interface CargaItem {
  _id: string;
  codigoContenedor: string;
  tipo: TipoCarga;
  pesoToneladas: number;
  numeroPrecinto?: string;
  valorFleteUSD?: number;
  cotizacionId?: string;
  viajeId?: PopulatedViaje | string;
  clienteId?: PopulatedUser | string;
  manifiestoAduanero?: {
    numeroDocumento?: string;
    fechaEmision?: string;
    partidaArancelaria?: string;
    estadoAduana?: EstadoAduana;
  };
  historialEventos?: TimelineEvent[];
}

interface ManifiestoBL {
  numeroDocumento: string;
  fechaEmision: string;
  partidaArancelaria: string;
  estadoAduana: string;
  consignatario: {
    nombre: string;
    empresa: string;
    ruc: string;
    direccionLegal: string;
  };
  contenedor: {
    codigo: string;
    tipo: string;
    pesoToneladas: number;
    numeroPrecinto: string;
    valorFleteUSD: number;
  };
  embarque: {
    codigo?: string;
    buque?: string;
    origen?: string;
    destino?: string;
    estado?: string;
  } | null;
  eventos: TimelineEvent[];
}

interface ClientOption {
  id: string;
  label: string;
}

interface ViajeOption {
  id: string;
  codigo: string;
  label: string;
}

interface CargoFormState {
  viajeId: string;
  clienteId: string;
  codigoContenedor: string;
  tipo: TipoCarga;
  pesoToneladas: string;
  numeroPrecinto: string;
  valorFleteUSD: string;
  partidaArancelaria: string;
  estadoAduana: EstadoAduana;
  ubicacionInicial: string;
  cotizacionId: string;
}

interface EventFormState {
  estado: string;
  ubicacion: string;
  descripcion: string;
  fecha: string;
  completado: boolean;
}

function emptyCargoForm(): CargoFormState {
  return {
    viajeId: '',
    clienteId: '',
    codigoContenedor: '',
    tipo: 'Seco',
    pesoToneladas: '',
    numeroPrecinto: '',
    valorFleteUSD: '',
    partidaArancelaria: '8471.30.00.00',
    estadoAduana: 'declarado',
    ubicacionInicial: '',
    cotizacionId: '',
  };
}

function emptyEventForm(): EventFormState {
  return {
    estado: '',
    ubicacion: '',
    descripcion: '',
    fecha: '',
    completado: true,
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

function normalizeCargoType(raw: string | null): TipoCarga {
  return raw && raw.toLowerCase().includes('refrig') ? 'Refrigerado' : 'Seco';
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
  selector: 'app-web-cargas',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, WebSkeletonComponent],
  templateUrl: './web-cargas.page.html',
  styleUrl: './web-cargas.page.scss',
})
export class WebCargasPage {
  private readonly sessions = inject(WebSessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly lifetime = new AbortController();

  private readonly cargoDialog = viewChild<ElementRef<HTMLDialogElement>>('cargoDialog');
  private readonly eventsDialog = viewChild<ElementRef<HTMLDialogElement>>('eventsDialog');
  private readonly manifestDialog = viewChild<ElementRef<HTMLDialogElement>>('manifestDialog');

  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly reloadTrigger = signal(0);
  private prefillApplied = '';

  readonly session = this.sessions.session;
  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  readonly cargas = signal<CargaItem[]>([]);
  readonly viajes = signal<ViajeOption[]>([]);
  readonly adminClients = signal<ClientOption[]>([]);

  readonly searchQuery = signal('');
  readonly viajeFilter = signal('');
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly formError = signal('');

  readonly editingCargo = signal<CargaItem | null>(null);
  readonly cargoForm = signal<CargoFormState>(emptyCargoForm());
  readonly deletingCargo = signal<CargaItem | null>(null);

  readonly timelineCargo = signal<CargaItem | null>(null);
  readonly editingEventIndex = signal<number | null>(null);
  readonly eventForm = signal<EventFormState>(emptyEventForm());
  readonly eventError = signal('');

  readonly manifestLoading = signal(false);
  readonly manifestError = signal('');
  readonly activeManifest = signal<ManifiestoBL | null>(null);

  readonly clientOptions = computed<ClientOption[]>(() => {
    if (this.isAdmin()) return this.adminClients();
    const map = new Map<string, string>();
    for (const carga of this.cargas()) {
      if (isRecord(carga.clienteId)) {
        const id = extractId(carga.clienteId);
        if (!id) continue;
        const nombre = typeof carga.clienteId['nombre'] === 'string' ? carga.clienteId['nombre'] : id;
        const correo = typeof carga.clienteId['correo'] === 'string' ? ` (${carga.clienteId['correo']})` : '';
        map.set(id, `${nombre}${correo}`);
      }
    }
    return [...map.entries()].map(([id, label]) => ({ id, label }));
  });

  constructor() {
    this.destroy.onDestroy(() => this.lifetime.abort());

    effect((onCleanup) => {
      const account = this.session();
      const role = account?.usuario.rol;
      if (!account || (role !== 'admin' && role !== 'gerente')) {
        this.viajes.set([]);
        this.adminClients.set([]);
        return;
      }
      const controller = new AbortController();
      onCleanup(() => controller.abort());
      void this.loadCatalogs(account.accessToken, role === 'admin', controller.signal);
    });

    effect((onCleanup) => {
      const account = this.session();
      const role = account?.usuario.rol;
      const q = this.searchQuery().trim();
      const viajeId = this.viajeFilter();
      this.reloadTrigger();

      if (!account || (role !== 'admin' && role !== 'gerente')) {
        this.cargas.set([]);
        this.loading.set(false);
        this.error.set('Inicia sesión como administrador o gerente para gestionar cargas.');
        return;
      }

      const controller = new AbortController();
      onCleanup(() => controller.abort());
      this.loading.set(true);
      this.error.set('');
      void this.loadCargas(account.accessToken, q, viajeId, controller.signal);
    });

    effect(() => {
      const params = this.queryParams();
      const cotizacionId = params.get('cotizacionId') ?? '';
      const clienteId = params.get('clienteId') ?? '';
      const tipo = params.get('tipo');
      const monto = params.get('monto') ?? '';
      const key = `${cotizacionId}|${clienteId}|${tipo ?? ''}|${monto}`;
      if ((!cotizacionId && !clienteId) || key === this.prefillApplied) return;
      if (!this.session()) return;
      this.prefillApplied = key;
      this.openCreate({
        cotizacionId,
        clienteId,
        tipo: normalizeCargoType(tipo),
        valorFleteUSD: monto,
      });
    });
  }

  reload(): void {
    this.reloadTrigger.update((value) => value + 1);
  }

  viajeLabel(carga: CargaItem): string {
    const v = carga.viajeId;
    if (!v) return 'Sin viaje';
    if (typeof v === 'string') return v;
    const buque = isRecord(v.buqueId) && typeof v.buqueId['nombre'] === 'string' ? ` · ${v.buqueId['nombre']}` : '';
    const origen = isRecord(v.origenId) && typeof v.origenId['ciudad'] === 'string' ? v.origenId['ciudad'] : '';
    const destino = isRecord(v.destinoId) && typeof v.destinoId['ciudad'] === 'string' ? v.destinoId['ciudad'] : '';
    const ruta = origen && destino ? ` (${origen} → ${destino})` : '';
    return `${v.codigo ?? extractId(v)}${buque}${ruta}`;
  }

  clienteLabel(carga: CargaItem): string {
    const c = carga.clienteId;
    if (!c) return 'Sin cliente';
    if (typeof c === 'string') return c;
    return c.nombre ?? c.correo ?? extractId(c);
  }

  updateCargoField<K extends keyof CargoFormState>(key: K, value: CargoFormState[K]): void {
    this.cargoForm.update((current) => ({ ...current, [key]: value }));
    this.formError.set('');
  }

  updateEventField<K extends keyof EventFormState>(key: K, value: EventFormState[K]): void {
    this.eventForm.update((current) => ({ ...current, [key]: value }));
    this.eventError.set('');
  }

  openCreate(prefill?: Partial<CargoFormState>): void {
    this.editingCargo.set(null);
    this.deletingCargo.set(null);
    this.formError.set('');
    this.cargoForm.set({ ...emptyCargoForm(), ...prefill });
    afterNextRender(() => this.cargoDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  openEdit(carga: CargaItem): void {
    this.editingCargo.set(carga);
    this.deletingCargo.set(null);
    this.formError.set('');
    this.cargoForm.set({
      viajeId: extractId(carga.viajeId),
      clienteId: extractId(carga.clienteId),
      codigoContenedor: carga.codigoContenedor,
      tipo: carga.tipo,
      pesoToneladas: String(carga.pesoToneladas ?? ''),
      numeroPrecinto: carga.numeroPrecinto ?? '',
      valorFleteUSD: carga.valorFleteUSD !== undefined ? String(carga.valorFleteUSD) : '',
      partidaArancelaria: carga.manifiestoAduanero?.partidaArancelaria ?? '',
      estadoAduana: carga.manifiestoAduanero?.estadoAduana ?? 'declarado',
      ubicacionInicial: '',
      cotizacionId: carga.cotizacionId ?? '',
    });
    afterNextRender(() => this.cargoDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  openDelete(carga: CargaItem): void {
    if (!this.isAdmin()) return;
    this.deletingCargo.set(carga);
    this.editingCargo.set(null);
    this.formError.set('');
    afterNextRender(() => this.cargoDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  closeCargoDialog(): void {
    if (!this.busy()) this.cargoDialog()?.nativeElement.close();
  }

  onCargoDialogClosed(): void {
    this.editingCargo.set(null);
    this.deletingCargo.set(null);
    this.formError.set('');
  }

  async submitCargo(): Promise<void> {
    const account = this.session();
    if (!account || this.busy()) return;

    const toDelete = this.deletingCargo();
    if (toDelete) {
      await this.confirmDelete(toDelete, account.accessToken);
      return;
    }

    const form = this.cargoForm();
    const editing = this.editingCargo();
    const codigoContenedor = form.codigoContenedor.trim();
    const peso = Number(form.pesoToneladas);

    if (!form.viajeId.trim()) {
      this.formError.set('Selecciona un viaje marítimo.');
      return;
    }
    if (!/^[a-f\d]{24}$/i.test(form.clienteId.trim())) {
      this.formError.set('Indica un identificador de cliente válido (ObjectId de 24 caracteres).');
      return;
    }
    if (codigoContenedor.length < 3) {
      this.formError.set('El código del contenedor debe tener al menos 3 caracteres.');
      return;
    }
    if (!Number.isFinite(peso) || peso < 0) {
      this.formError.set('Ingresa un peso válido en toneladas.');
      return;
    }

    const payload: Record<string, unknown> = {
      viajeId: form.viajeId.trim(),
      clienteId: form.clienteId.trim(),
      codigoContenedor,
      tipo: form.tipo,
      pesoToneladas: peso,
    };

    if (form.numeroPrecinto.trim()) payload['numeroPrecinto'] = form.numeroPrecinto.trim();
    if (form.valorFleteUSD.trim() !== '') {
      const flete = Number(form.valorFleteUSD);
      if (!Number.isFinite(flete) || flete < 0) {
        this.formError.set('El valor del flete debe ser un número positivo.');
        return;
      }
      payload['valorFleteUSD'] = flete;
    }
    if (form.partidaArancelaria.trim()) payload['partidaArancelaria'] = form.partidaArancelaria.trim();
    if (form.cotizacionId.trim()) payload['cotizacionId'] = form.cotizacionId.trim();
    if (editing) {
      payload['estadoAduana'] = form.estadoAduana;
    } else if (form.ubicacionInicial.trim()) {
      payload['ubicacionInicial'] = form.ubicacionInicial.trim();
    }

    this.busy.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const path = editing ? `cargas/${encodeURIComponent(editing._id)}` : 'cargas';
      const response = await webRequest(path, {
        token: account.accessToken,
        method: editing ? 'PATCH' : 'POST',
        body: payload,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo guardar la carga.'));
      }
      this.cargoDialog()?.nativeElement.close();
      this.notice.set(editing ? 'Carga actualizada correctamente.' : 'Carga registrada correctamente.');
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No se pudo guardar la carga.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  private async confirmDelete(carga: CargaItem, token: string): Promise<void> {
    this.busy.set(true);
    this.formError.set('');
    this.notice.set('');
    try {
      const response = await webRequest(`cargas/${encodeURIComponent(carga._id)}`, {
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
        throw new Error(apiErrorMessage(errBody, 'No se pudo eliminar la carga.'));
      }
      this.cargoDialog()?.nativeElement.close();
      this.notice.set(`Contenedor ${carga.codigoContenedor} eliminado.`);
      this.reload();
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.formError.set(err instanceof Error ? err.message : 'No se pudo eliminar la carga.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  openTimeline(carga: CargaItem): void {
    this.timelineCargo.set(carga);
    this.editingEventIndex.set(null);
    this.eventForm.set(emptyEventForm());
    this.eventError.set('');
    afterNextRender(() => this.eventsDialog()?.nativeElement.showModal(), { injector: this.injector });
  }

  closeTimeline(): void {
    if (!this.busy()) this.eventsDialog()?.nativeElement.close();
  }

  startEditEvent(index: number, ev: TimelineEvent): void {
    this.editingEventIndex.set(index);
    this.eventError.set('');
    this.eventForm.set({
      estado: ev.estado,
      ubicacion: ev.ubicacion,
      descripcion: ev.descripcion ?? '',
      fecha: toDatetimeLocal(ev.fecha),
      completado: ev.completado !== false,
    });
  }

  cancelEditEvent(): void {
    this.editingEventIndex.set(null);
    this.eventForm.set(emptyEventForm());
    this.eventError.set('');
  }

  async submitEvent(): Promise<void> {
    const account = this.session();
    const carga = this.timelineCargo();
    if (!account || !carga || this.busy()) return;

    const form = this.eventForm();
    const estado = form.estado.trim();
    const ubicacion = form.ubicacion.trim();
    if (estado.length < 3 || ubicacion.length < 2) {
      this.eventError.set('Indica un estado (mínimo 3 caracteres) y una ubicación (mínimo 2 caracteres).');
      return;
    }

    const body: Record<string, unknown> = {
      estado,
      ubicacion,
      completado: form.completado,
    };
    if (form.descripcion.trim()) body['descripcion'] = form.descripcion.trim();
    if (form.fecha.trim()) {
      const parsed = Date.parse(form.fecha + 'Z');
      if (!Number.isFinite(parsed)) {
        this.eventError.set('La fecha del evento no es válida.');
        return;
      }
      body['fecha'] = new Date(parsed).toISOString();
    }

    const editIdx = this.editingEventIndex();
    const isEdit = editIdx !== null;
    const path = isEdit
      ? `cargas/${encodeURIComponent(carga._id)}/eventos/${editIdx}`
      : `cargas/${encodeURIComponent(carga._id)}/eventos`;

    this.busy.set(true);
    this.eventError.set('');
    this.notice.set('');
    try {
      const response = await webRequest(path, {
        token: account.accessToken,
        method: isEdit ? 'PATCH' : 'POST',
        body,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) {
        const errBody: unknown = await response.json().catch(() => null);
        throw new Error(apiErrorMessage(errBody, 'No se pudo registrar el evento.'));
      }
      const data = await readWebData(response);
      const updatedEvents = isRecord(data)
        ? (Array.isArray(data['historialEventos'])
          ? (data['historialEventos'] as TimelineEvent[])
          : Array.isArray(data['eventos'])
            ? (data['eventos'] as TimelineEvent[])
            : null)
        : null;
      if (updatedEvents) {
        const refreshed: CargaItem = { ...carga, historialEventos: updatedEvents };
        this.timelineCargo.set(refreshed);
        this.cargas.update((list) => list.map((item) => (item._id === carga._id ? refreshed : item)));
      } else {
        this.reload();
      }
      this.editingEventIndex.set(null);
      this.eventForm.set(emptyEventForm());
      this.notice.set(isEdit ? 'Hito actualizado en el timeline.' : 'Nuevo hito agregado al timeline.');
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.eventError.set(err instanceof Error ? err.message : 'No se pudo guardar el evento.');
      }
    } finally {
      this.busy.set(false);
    }
  }

  async openManifest(carga: CargaItem): Promise<void> {
    const account = this.session();
    if (!account) return;
    this.activeManifest.set(null);
    this.manifestError.set('');
    this.manifestLoading.set(true);
    afterNextRender(() => this.manifestDialog()?.nativeElement.showModal(), { injector: this.injector });

    try {
      const response = await webRequest(`cargas/${encodeURIComponent(carga._id)}/manifiesto`, {
        token: account.accessToken,
        signal: this.lifetime.signal,
      });
      if (response.status === 401) {
        this.handleUnauthorized(account.accessToken);
        return;
      }
      if (!response.ok) throw new Error('No se pudo obtener el manifiesto aduanero.');
      const data = await readWebData(response);
      if (!isRecord(data)) throw new Error('Manifiesto no válido.');
      this.activeManifest.set(data as unknown as ManifiestoBL);
    } catch (err) {
      if (!this.lifetime.signal.aborted) {
        this.manifestError.set(err instanceof Error ? err.message : 'Error al consultar el manifiesto.');
      }
    } finally {
      if (!this.lifetime.signal.aborted) this.manifestLoading.set(false);
    }
  }

  closeManifest(): void {
    this.manifestDialog()?.nativeElement.close();
  }

  downloadManifest(): void {
    const manifest = this.activeManifest();
    if (!manifest) return;
    const lines = [
      'NAVIPORT TRACKING — MANIFIESTO ADUANERO (BILL OF LADING)',
      `Documento: ${manifest.numeroDocumento}`,
      `Fecha emisión: ${manifest.fechaEmision}`,
      `Partida arancelaria: ${manifest.partidaArancelaria}`,
      `Estado aduana: ${manifest.estadoAduana}`,
      '',
      'CONSIGNATARIO',
      `Nombre: ${manifest.consignatario.nombre}`,
      `Empresa: ${manifest.consignatario.empresa}`,
      `RUC: ${manifest.consignatario.ruc}`,
      `Dirección: ${manifest.consignatario.direccionLegal}`,
      '',
      'CONTENEDOR',
      `Código: ${manifest.contenedor.codigo}`,
      `Tipo: ${manifest.contenedor.tipo}`,
      `Peso: ${manifest.contenedor.pesoToneladas} t`,
      `Precinto: ${manifest.contenedor.numeroPrecinto}`,
      `Valor flete USD: ${manifest.contenedor.valorFleteUSD}`,
      '',
      'EMBARQUE',
      `Viaje: ${manifest.embarque?.codigo ?? 'N/A'}`,
      `Buque: ${manifest.embarque?.buque ?? 'N/A'}`,
      `Origen: ${manifest.embarque?.origen ?? 'N/A'}`,
      `Destino: ${manifest.embarque?.destino ?? 'N/A'}`,
      '',
      'HISTORIAL DE EVENTOS',
      ...manifest.eventos.map(
        (ev, idx) => `${idx + 1}. [${ev.completado ? 'OK' : 'PENDIENTE'}] ${ev.estado} — ${ev.ubicacion} (${ev.fecha})`,
      ),
    ];
    downloadFile({
      blob: new Blob([lines.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
      filename: `${manifest.numeroDocumento}.txt`,
    });
  }

  private async loadCatalogs(token: string, loadUsers: boolean, signal: AbortSignal): Promise<void> {
    try {
      const requests: [Promise<Response>, Promise<Response> | null] = [
        webRequest('viajes', { token, signal }),
        loadUsers ? webRequest('auth/usuarios', { token, signal }) : null,
      ];
      const [viajesRes, usersRes] = await Promise.all([requests[0], requests[1]]);
      if (signal.aborted) return;

      if (viajesRes.ok) {
        const rawViajes = await readWebData(viajesRes);
        if (Array.isArray(rawViajes)) {
          const parsed = rawViajes.filter(isRecord).flatMap((v) => {
            const id = extractId(v);
            const codigo = typeof v['codigo'] === 'string' ? v['codigo'] : '';
            if (!id || !codigo) return [];
            const buque = isRecord(v['buqueId']) && typeof v['buqueId']['nombre'] === 'string' ? v['buqueId']['nombre'] : '';
            const origen = isRecord(v['origenId']) && typeof v['origenId']['ciudad'] === 'string' ? v['origenId']['ciudad'] : '';
            const destino = isRecord(v['destinoId']) && typeof v['destinoId']['ciudad'] === 'string' ? v['destinoId']['ciudad'] : '';
            const extra = [buque, origen && destino ? `${origen} → ${destino}` : ''].filter(Boolean).join(' · ');
            return [{ id, codigo, label: extra ? `${codigo} — ${extra}` : codigo }];
          });
          this.viajes.set(parsed);
        }
      }

      if (usersRes?.ok) {
        const rawUsers = await readWebData(usersRes);
        if (Array.isArray(rawUsers)) {
          const clients = rawUsers.filter(isRecord).flatMap((u) => {
            if (u['rol'] !== 'cliente') return [];
            const id = extractId(u);
            const nombre = typeof u['nombre'] === 'string' ? u['nombre'] : '';
            const correo = typeof u['correo'] === 'string' ? u['correo'] : '';
            if (!id) return [];
            return [{ id, label: correo ? `${nombre || id} (${correo})` : nombre || id }];
          });
          this.adminClients.set(clients);
        }
      }
    } catch {
      // Catalogs can be retried; non-blocking if table loads
    }
  }

  private async loadCargas(token: string, q: string, viajeId: string, signal: AbortSignal): Promise<void> {
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (viajeId) params.set('viajeId', viajeId);
      const query = params.toString();
      const response = await webRequest(query ? `cargas?${query}` : 'cargas', { token, signal });
      if (signal.aborted) return;
      if (response.status === 401) {
        this.handleUnauthorized(token);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await readWebData(response);
      if (!Array.isArray(data)) throw new Error();
      this.cargas.set(data as CargaItem[]);
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar las cargas registradas.');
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
