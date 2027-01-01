import { Component, DestroyRef, Injector, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { Records } from '../api/records';
import { ConfirmarIdentidad } from '../seguridad/confirmar-identidad.service';
import { avisoCarga } from '../seguridad/en-curso';
import { ApiError, SessionApi } from '../api/session-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { formatMoney, formatTonnes, plural } from '../ui/format';
import { PaginasComponent, paginate } from '../ui/paginas.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';
import { CargaDetalleComponent } from './carga-detalle.component';
import { CargaFormComponent } from './carga-form.component';
import { ciudadesDe, clienteNombre, clientesDe, estadoAduana, filtrarCargas, opcionCliente, opcionViaje, viajeTexto, type Carga, type Opcion } from './carga';

/** Cargas de Administración y Gerencia. Solo Administración elimina. */
@Component({
  selector: 'app-web-cargas',
  imports: [ActionButtonComponent, CargaDetalleComponent, CargaFormComponent, ConfirmDialogComponent, IonIcon, PaginasComponent, WebSkeletonComponent, WebToastComponent],
  templateUrl: './web-cargas.page.html',
})
export class WebCargasPage {
  private readonly api = inject(SessionApi);
  private readonly identity = inject(ConfirmarIdentidad);
  private readonly session = inject(WebSessionService).session;
  private readonly injector = inject(Injector);
  private readonly lifetime = new AbortController();
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  readonly form = viewChild.required(CargaFormComponent);
  readonly detail = viewChild.required(CargaDetalleComponent);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  readonly icons = { refreshOutline };
  readonly viajeTexto = viajeTexto;
  readonly clienteNombre = clienteNombre;
  readonly estadoAduana = estadoAduana;
  readonly tonnes = formatTonnes;
  readonly money = formatMoney;

  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  private readonly records = new Records<Carga>('cargas', 'No se pudieron consultar las cargas');
  readonly cargas = this.records.items;
  readonly trips = signal<readonly Opcion[]>([]);
  private readonly adminClients = signal<readonly Opcion[]>([]);
  readonly clients = computed(() => this.isAdmin() ? this.adminClients() : clientesDe(this.cargas() ?? []));
  readonly search = signal('');
  readonly origin = signal('');
  readonly destination = signal('');
  readonly origins = computed(() => ciudadesDe(this.cargas() ?? [], 'origen'));
  /** Solo destinos con cargas desde el origen elegido. */
  readonly destinations = computed(() => ciudadesDe(filtrarCargas(this.cargas() ?? [], '', this.origin()), 'destino'));
  readonly filtering = computed(() => !!(this.search().trim() || this.origin() || this.destination()));
  readonly visible = computed(() => filtrarCargas(this.cargas() ?? [], this.search(), this.origin(), this.destination()));
  readonly pages = paginate(this.visible, 12);
  readonly loading = this.records.loading;
  readonly busy = signal(false);
  readonly error = this.records.error;
  readonly notice = new TimedNotice();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.load();
    // Una cotización aprobada abre el formulario ya completo.
    effect(() => {
      const params = this.query();
      const cotizacionId = params.get('cotizacionId') ?? '';
      const clienteId = params.get('clienteId') ?? '';
      if (!cotizacionId && !clienteId) return;
      afterNextRender(() => this.form().create({
        cotizacionId, clienteId,
        tipo: params.get('tipo')?.toLowerCase().includes('refrig') ? 'Refrigerado' : 'Seco',
        valorFleteUSD: params.get('monto') ?? '',
      }), { injector: this.injector });
    });
  }

  summary(cargas: readonly Carga[]): string {
    return `${plural(cargas.length, 'carga registrada', 'cargas registradas')} · ${formatTonnes(cargas.reduce((sum, carga) => sum + (carga.pesoToneladas || 0), 0))}`;
  }

  clearFilters(): void {
    this.search.set('');
    this.origin.set('');
    this.destination.set('');
  }

  setOrigin(city: string): void {
    this.origin.set(city);
    if (!this.destinations().includes(this.destination())) this.destination.set('');
  }

  async load(): Promise<void> {
    if (this.loading()) return;
    void this.loadCatalogs(this.lifetime.signal);
    await this.records.load();
  }

  replace(carga: Carga): void {
    this.cargas.update(cargas => cargas?.map(item => item._id === carga._id ? carga : item) ?? null);
  }

  onSaved(message: string): void {
    this.notice.show(message);
    void this.load();
  }

  async edit(carga: Carga): Promise<void> {
    if (await this.identity.antesDe(`Editar ${carga.codigoContenedor}`, avisoCarga(carga))) this.form().edit(carga);
  }

  async remove(carga: Carga): Promise<void> {
    if (!await this.identity.antesDe(`Eliminar ${carga.codigoContenedor}`, avisoCarga(carga))) return;
    const accepted = await this.confirm().ask({
      title: '¿Eliminar la carga?',
      message: `Se eliminará el contenedor ${carga.codigoContenedor}. No se puede deshacer.`,
      effects: ['Su peso se descuenta del resumen de carga del viaje.'],
      accept: 'Eliminar carga', stay: 'Conservar carga', tone: 'danger',
    });
    if (!accepted || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.call(`cargas/${encodeURIComponent(carga._id)}`, { method: 'DELETE', signal: this.lifetime.signal });
      this.notice.show(`Contenedor ${carga.codigoContenedor} eliminado.`);
      await this.load();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos eliminar la carga.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Listas del formulario; si fallan, la tabla sigue siendo útil. */
  private async loadCatalogs(signal: AbortSignal): Promise<void> {
    const [trips, users] = await Promise.allSettled([
      this.api.list('viajes', signal),
      this.isAdmin() ? this.api.list('auth/usuarios', signal) : [],
    ]);
    if (trips.status === 'fulfilled') this.trips.set(trips.value.map(opcionViaje));
    if (users.status === 'fulfilled') this.adminClients.set(users.value.filter(user => user['rol'] === 'cliente').map(opcionCliente));
  }
}
