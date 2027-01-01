import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, readWebData, webRequest } from '../api/web-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { PaginasComponent, paginate } from '../ui/paginas.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';
import { OperationSource, operationRows } from './operation-sources';
import { fieldError, fieldValue, operationPayload, relationError, type Field, type OperationEdit } from './operation-edit';
import { ConfirmarIdentidad } from '../seguridad/confirmar-identidad.service';
import { DialogCloseComponent } from '../ui/dialog-close.component';

export type RecordRow = ReturnType<typeof operationRows>[number];
type Editor = { action: 'create' | 'edit' | 'delete' | 'status'; row?: RecordRow };
type Lookup = 'buques' | 'puertos';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: ReturnType<typeof operationRows> };

@Component({
  selector: 'app-operation-list',
  imports: [ActionButtonComponent, DialogCloseComponent, IonIcon, PaginasComponent, WebSkeletonComponent, WebToastComponent],
  templateUrl: './operation-list.component.html',
  styleUrl: './operation-list.component.scss',
})
export class OperationListComponent {
  private readonly sessions = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly identity = inject(ConfirmarIdentidad);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly retry = signal(0);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private lookupRequest?: AbortController;
  private readonly result = signal<{ token: string; source: OperationSource; state: ListState } | null>(null);
  readonly loading = signal(false);
  readonly icons = { refreshOutline };

  readonly source = input.required<OperationSource>();
  readonly role = input.required<'admin' | 'gerente'>();
  readonly management = input<OperationEdit>();
  /** Con `true`, cada fila abre su ficha: se avisa con `opened`. */
  readonly openable = input(false);
  readonly opened = output<RecordRow>();
  /** La lista se volvió a consultar: por un cambio guardado o a petición del usuario. */
  readonly refreshed = output<void>();
  readonly admin = computed(() => {
    const expectedRole = this.role();
    const sessionRole = this.sessions.session()?.usuario.rol;
    return sessionRole === expectedRole && (expectedRole === 'admin' || expectedRole === 'gerente')
      ? this.management()
      : undefined;
  });
  /** Filtro de estado; `?estado=` en la dirección lo preselecciona (p. ej. desde las cifras de Inicio). */
  readonly filter = linkedSignal(() => {
    const value = this.query().get('estado') ?? '';
    return this.management()?.filter?.choices.some(([choice]) => choice === value) ? value : '';
  });
  /** Filtros propios de la lista; `?rol=cliente` (o la clave de otro filtro) en la dirección lo preselecciona. */
  readonly customFilters = linkedSignal<Record<string, string>>(() => {
    const query = this.query();
    return Object.fromEntries((this.source().filters ?? []).flatMap(field => {
      const value = query.get(field.key);
      return value ? [[field.key, value]] : [];
    }));
  });
  readonly editor = signal<Editor | null>(null);
  readonly values = signal<Record<string, string>>({});
  readonly initial = signal<Record<string, string>>({});
  readonly touched = signal<ReadonlySet<string>>(new Set());
  readonly busy = signal(false);
  readonly lookupBusy = signal(false);
  readonly lookupFailed = signal(false);
  readonly options = signal<Partial<Record<Lookup, [string, string][]>>>({});
  readonly formError = signal('');
  readonly notice = new TimedNotice();
  readonly fields = computed(() => {
    const editor = this.editor();
    if (editor?.action !== 'create' && editor?.action !== 'edit') return [];
    return this.admin()?.fields.filter(field => (editor.action === 'create' ? !field.editOnly : !field.createOnly)) ?? [];
  });
  readonly relationError = computed(() => relationError(this.values()));
  readonly invalid = computed(() => this.fields().some(field => !!this.errorFor(field)) || !!this.relationError());
  readonly search = linkedSignal(() => this.query().get('q') ?? '');
  readonly state = computed<ListState>(() => {
    const account = this.sessions.session();
    if (account?.usuario.rol !== this.role()) {
      return { kind: 'error', message: 'Inicia sesión con una cuenta autorizada para consultar estos datos.' };
    }
    const result = this.result();
    return result?.token === account.accessToken ? result.state : { kind: 'loading' };
  });
  readonly filtered = computed(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    const filter = this.filter();
    const readFilter = this.admin()?.filter?.read;
    const custom = this.source().filters ?? [];
    const values = this.customFilters();
    return state.rows.filter(({ cells, data }) => (!filter || readFilter?.(data) === filter)
      && cells.some((cell) => String(cell).toLocaleLowerCase('es-EC').includes(query))
      && custom.every(field => !values[field.key] || field.match(data, values[field.key].trim().toLowerCase())));
  });

  readonly pages = paginate(this.filtered, 12);

  constructor() {
    this.destroy.onDestroy(() => this.lookupRequest?.abort());
    // `?accion=nuevo` (desde Inicio) abre el formulario de alta cuando la lista ya cargó, y se quita de la dirección.
    effect(() => {
      if (this.query().get('accion') !== 'nuevo' || this.state().kind !== 'ready' || !this.admin()) return;
      untracked(() => {
        void this.router.navigate([], { relativeTo: this.route, queryParams: { accion: null }, queryParamsHandling: 'merge', replaceUrl: true });
        void this.request('create');
      });
    });
    // `?ver=<código>` (desde Inicio u otra ficha) abre la ficha de ese registro.
    effect(() => {
      const code = this.query().get('ver');
      const state = this.state();
      if (!code || state.kind !== 'ready' || !this.openable()) return;
      untracked(() => {
        void this.router.navigate([], { relativeTo: this.route, queryParams: { ver: null }, queryParamsHandling: 'merge', replaceUrl: true });
        const row = state.rows.find(({ cells }) => cells[0] === code);
        if (row) this.opened.emit(row); else this.search.set(code);
      });
    });
    effect((onCleanup) => {
      const account = this.sessions.session();
      const source = this.source();
      const role = this.role();
      this.retry();
      if (account?.usuario.rol !== role) return;
      const request = new AbortController();
      onCleanup(() => request.abort());
      // Al recargar se conservan las filas visibles hasta que llegan las nuevas.
      const previous = untracked(this.result);
      if (previous?.token !== account.accessToken || previous.source !== source) this.result.set({ token: account.accessToken, source, state: { kind: 'loading' } });
      this.loading.set(true);
      void this.load(source, account.accessToken, request.signal).then((state) => {
        if (request.signal.aborted) return;
        this.loading.set(false);
        this.result.set({ token: account.accessToken, source, state });
      });
    });
  }

  /** Vuelve a consultar y avisa a la página, para que actualice sus resúmenes. */
  refresh(): void {
    this.reload();
    this.refreshed.emit();
  }

  clearFilters(): void {
    this.search.set('');
    this.filter.set('');
    this.customFilters.set({});
  }

  reload(): void {
    this.retry.update((value) => value + 1);
  }

  setCustomFilter(key: string, value: string): void {
    this.customFilters.update(filters => ({ ...filters, [key]: value }));
  }

  /** Tono de la celda; solo se aplica a la columna que la fuente declara como estado. */
  statusTone(value: string | number, column: number): 'success' | 'danger' | 'pending' | 'info' | null {
    if (column !== this.source().statusColumn) return null;
    const normalized = String(value).toLocaleLowerCase('es-EC');
    // Lo negativo va primero: «Inactivo» contiene «activo».
    if (/suspendido|inactivo|rechazado|retras/.test(normalized)) return 'danger';
    if (/activo|finalizado|completado|aprobado/.test(normalized)) return 'success';
    if (/pendiente|programado|mantenimiento/.test(normalized)) return 'pending';
    return 'info';
  }

  /** Nombre del registro abierto en la ventana, para los mensajes de confirmación. */
  editorName(): string {
    return String(this.editor()?.row?.cells[0] ?? '');
  }

  isOwnAccount(row: RecordRow): boolean {
    const user = this.sessions.session()?.usuario;
    return user?.id === row.id || user?.correo === row.data['correo'];
  }

  errorFor(field: Field): string {
    return fieldError(field, this.values()[field.key] ?? '');
  }

  change(field: string, value: string): void {
    this.values.update(values => ({ ...values, [field]: value }));
    this.touched.update(touched => new Set([...touched, field]));
    this.formError.set('');
  }

  /** Un registro en marcha no se edita sin más: antes se avisa y se confirma la contraseña. */
  async request(action: Editor['action'], row?: RecordRow): Promise<void> {
    const edit = this.admin();
    if (!edit) return;
    const verb = { create: 'Agregar', edit: 'Editar', delete: 'Eliminar', status: row?.data['activo'] ? 'Suspender' : 'Activar' }[action];
    if (await this.identity.antesDe(`${verb} ${row ? row.cells[0] : edit.singular}`, row ? edit.caution?.(row.data) : '', edit.accounts)) this.open(action, row);
  }

  open(action: Editor['action'], row?: RecordRow): void {
    const edit = this.admin();
    if (!edit || this.busy()) return;
    if (action === 'create' && edit.allowCreate === false) return;
    if (action === 'delete' && (!row || !edit.remove?.(row.data))) return;
    if (action === 'status' && (!row || !edit.accounts)) return;
    this.editor.set({ action, row });
    const initial = Object.fromEntries(this.fields().map(field => [field.key, fieldValue(field, row?.data)]));
    this.initial.set(initial);
    this.values.set(initial);
    this.touched.set(new Set());
    this.formError.set('');
    this.lookupFailed.set(false);
    afterNextRender(() => this.dialog()?.nativeElement.showModal(), { injector: this.injector });
    if (this.fields().some(field => field.lookup)) {
      this.options.set({});
      void this.loadOptions();
    }
  }

  close(): void {
    if (!this.busy()) this.dialog()?.nativeElement.close();
  }

  closed(): void {
    this.lookupRequest?.abort();
    this.lookupBusy.set(false);
    this.editor.set(null);
    this.values.set({});
    this.initial.set({});
  }

  async loadOptions(): Promise<void> {
    const token = this.sessions.session()?.accessToken;
    if (!token) return;
    this.lookupRequest?.abort();
    const request = new AbortController();
    this.lookupRequest = request;
    this.lookupBusy.set(true);
    this.lookupFailed.set(false);
    this.formError.set('');
    try {
      const paths = [...new Set(this.fields().flatMap(field => field.lookup ? [field.lookup] : []))];
      const pairs = await Promise.all(paths.map(async path => {
        const response = await webRequest(path, { token, signal: request.signal });
        if (!response.ok) throw new Error('Catálogo no disponible');
        const data = await readWebData(response);
        if (!Array.isArray(data)) throw new Error('Catálogo no válido');
        const choices = data.filter(isRecord).flatMap(entry => {
          const id = entry['_id'] ?? entry['id'];
          const name = entry['nombre'];
          return typeof id === 'string' && typeof name === 'string' ? [[id, name] as [string, string]] : [];
        });
        return [path, choices] as const;
      }));
      if (!request.signal.aborted) this.options.set(Object.fromEntries(pairs));
    } catch {
      if (!request.signal.aborted) {
        this.options.set({});
        this.lookupFailed.set(true);
      }
    } finally {
      if (!request.signal.aborted) this.lookupBusy.set(false);
    }
  }

  async submit(): Promise<void> {
    const editor = this.editor();
    const account = this.sessions.session();
    if (!editor || !this.admin() || !account || this.busy() || this.lookupBusy() || this.lookupFailed()) return;
    if (this.invalid()) {
      this.touched.set(new Set(this.fields().map(field => field.key)));
      // Al primer campo con error, para corregir sin buscarlo en un formulario largo.
      afterNextRender(() => this.dialog()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), { injector: this.injector });
      return;
    }
    if (this.fields().some(field => field.lookup && !this.options()[field.lookup]?.some(([id]) => id === this.values()[field.key]))) {
      this.formError.set('Selecciona un buque y puertos del catálogo vigente.');
      return;
    }
    const { action, row } = editor;
    const endpoint = this.source().endpoint + (row ? '/' + encodeURIComponent(row.id) : '');
    const payload = action === 'status' ? { activo: row?.data['activo'] !== true }
      : operationPayload(this.fields(), this.values(), row ? this.initial() : undefined);
    if (action === 'edit' && !Object.keys(payload).length) { this.close(); return; }
    if (row && this.admin()?.accounts && this.isOwnAccount(row) && (action === 'status' || 'rol' in payload)) {
      this.formError.set('Tu propia cuenta requiere otro administrador para cambiar de rol o estado.');
      return;
    }
    this.busy.set(true);
    this.formError.set('');
    this.notice.clear();
    try {
      const response = await webRequest(endpoint + (action === 'status' ? '/estado' : ''), {
        token: account.accessToken,
        method: action === 'create' ? 'POST' : action === 'delete' ? 'DELETE' : 'PATCH',
        body: action === 'delete' ? undefined : payload,
      });
      if (!response.ok) {
        const error: unknown = await response.json().catch(() => null);
        const message = isRecord(error) ? error['message'] : undefined;
        throw new Error(typeof message === 'string' ? message
          : Array.isArray(message) ? message.filter(item => typeof item === 'string').join(' ') : 'No pudimos guardar el cambio. Vuelve a intentarlo.');
      }
      if (this.sessions.session()?.accessToken !== account.accessToken) return;
      this.dialog()?.nativeElement.close();
      this.notice.show(doneMessage(action, this.admin()?.singular ?? 'registro', row?.data['activo'] === true));
      this.refresh();
    } catch (error) {
      this.formError.set(error instanceof Error ? error.message : 'No pudimos completar la acción. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.busy.set(false);
    }
  }

  private async load(source: OperationSource, token: string, signal: AbortSignal): Promise<ListState> {
    try {
      const response = await webRequest(source.endpoint, { token, signal });
      signal.throwIfAborted();
      if (response.status === 401 && this.sessions.expire(token)) {
        void this.router.navigate(['/servicios'], {
          queryParams: { acceso: 'login', destino: this.router.url },
          replaceUrl: true,
        });
      }
      if (response.status === 401 || response.status === 403) {
        return { kind: 'error', message: 'Tu cuenta no tiene acceso a esta consulta.' };
      }
      if (!response.ok) throw new Error('API request failed');
      return { kind: 'ready', rows: operationRows(await readWebData(response), source) };
    } catch {
      return { kind: 'error', message: 'No pudimos cargar los datos. Inténtalo de nuevo.' };
    }
  }
}

/** Aviso tras guardar: dice qué pasó con qué, no solo «Cambios guardados». */
function doneMessage(action: Editor['action'], singular: string, wasActive: boolean): string {
  const name = singular.charAt(0).toLocaleUpperCase('es') + singular.slice(1);
  if (action === 'status') return wasActive ? 'Usuario suspendido: su sesión se cerró al instante.' : 'Usuario activado: ya puede iniciar sesión.';
  if (action === 'delete') return `${name} eliminado.`;
  return action === 'create' ? `${name} agregado.` : 'Cambios guardados.';
}
