import { PortadaComponent } from '../../../shared/components/portada/portada.component';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonModal, IonSearchbar, IonSelect, IonSelectOption } from '@ionic/angular';
import { SinDemoPipe, sinDemo } from '../../demo.pipe';
import { MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { ApiShipment, SHIPMENT_STATUS_INFO, SHIPMENT_STATUS_ORDER, mapApiShipment } from '../client-shipment.mapper';
import { agendaDeLlegadas } from '../envio-textos';
import { gruposPorEstado } from '../panel-envio';
import { FilaRutaComponent } from '../piezas/fila-ruta.component';
import { Refrescable } from '../../refresco-de-pagina';

/** Pestañas de Envíos: las mismas que la web («En curso», «Con retraso», «Entregados»). */
export type TrackingTab = 'en_curso' | 'retrasados' | 'completados';

export const inTab: Record<TrackingTab, (item: MobileShipment) => boolean> = {
  en_curso: (item) => item.status !== 'ENTREGADO',
  retrasados: (item) => item.status === 'RETRASADO',
  completados: (item) => item.status === 'ENTREGADO',
};

@Component({
  selector: 'app-seguimiento',
  templateUrl: './seguimiento.page.html',
  styleUrls: ['./seguimiento.page.scss'],
  imports: [AyudaComponent, PortadaComponent, IonSearchbar, IonIcon, IonModal, IonSelect, IonSelectOption, FilaRutaComponent, SinDemoPipe],
})
export class SeguimientoPage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadShipments();
  }

  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly statusInfo = SHIPMENT_STATUS_INFO;
  /** Las dos listas de la pantalla. Lo retrasado no tiene pestaña: encabeza «En camino». */
  readonly listas: ReadonlyArray<{ id: TrackingTab; nombre: string }> = [
    { id: 'en_curso', nombre: 'En camino' },
    { id: 'completados', nombre: 'Entregados' },
  ];
  readonly shipments = signal<MobileShipment[]>([]);
  readonly loading = signal(true);
  readonly apiConnected = signal(false);
  readonly apiError = signal<string | null>(null);
  readonly activeTab = signal<TrackingTab>('en_curso');
  readonly searchQuery = signal('');
  readonly filterModalOpen = signal(false);
  readonly statusFilter = signal<'ALL' | MobileShipment['status']>('ALL');
  readonly vesselFilter = signal('ALL');
  readonly originFilter = signal('ALL');
  readonly destinationFilter = signal('ALL');

  readonly vesselOptions = computed(() =>
    [...new Set(this.shipments().map((item) => item.vessel))].sort(),
  );
  readonly originOptions = computed(() =>
    [...new Set(this.shipments().map((item) => item.originCity))].sort(),
  );
  readonly destinationOptions = computed(() =>
    [...new Set(this.shipments().map((item) => item.destinationCity))].sort(),
  );

  /** Estados que existen en la pestaña abierta (y el elegido): así ninguna opción lleva a una lista vacía. */
  readonly statusOptions = computed(() => {
    const present = new Set(this.shipments().filter(inTab[this.activeTab()]).map((item) => item.status));
    return SHIPMENT_STATUS_ORDER.filter((status) => present.has(status) || status === this.statusFilter());
  });
  /** El botón de filtros solo aparece si hay algo que elegir. */
  readonly canFilter = computed(
    () =>
      this.canPick(this.statusOptions(), this.statusFilter()) ||
      this.canPick(this.vesselOptions(), this.vesselFilter()) ||
      this.canPick(this.originOptions(), this.originFilter()) ||
      this.canPick(this.destinationOptions(), this.destinationFilter()),
  );

  /** Con cinco envíos o menos no hace falta buscar ni filtrar. */
  readonly listaLarga = computed(() => this.shipments().length > 5);
  private readonly enCamino = computed(() => this.shipments().filter(inTab.en_curso));
  readonly titulo = computed(() => {
    const n = this.enCamino().length;
    return n ? `${n} en camino` : 'Tus envíos';
  });
  readonly frase = computed(() => {
    if (this.loading() && !this.shipments().length) return 'Buscando tus envíos…';
    if (this.apiError()) return 'No pudimos actualizarlos';
    const tarde = this.enCamino().filter(({ status }) => status === 'RETRASADO').length;
    if (tarde) return tarde === 1 ? 'Uno llega con retraso' : `${tarde} llegan con retraso`;
    return this.enCamino().length ? 'Todos según lo previsto' : 'Nada en camino por ahora';
  });
  readonly agenda = computed(() => agendaDeLlegadas(this.filteredShipments()));
  readonly porEstado = computed(() => gruposPorEstado(this.filteredShipments()));
  /** Filtros rápidos: cuántos hay de cada estado con la búsqueda y los demás filtros puestos. El elegido no desaparece. */
  readonly estados = computed(() => {
    const visibles = gruposPorEstado(this.sinFiltroDeEstado());
    return gruposPorEstado(this.shipments())
      .map((grupo) => visibles.find(({ estado }) => estado === grupo.estado) ?? { ...grupo, envios: [] })
      .filter((grupo) => grupo.envios.length || grupo.estado === this.statusFilter());
  });
  readonly totalSinEstado = computed(() => this.sinFiltroDeEstado().length);
  /** Los filtros puestos, con su nombre («En ruta · Miami»), para no tener que recordarlos. */
  readonly filterSummary = computed(() => {
    const status = this.statusFilter();
    return [status === 'ALL' ? 'ALL' : SHIPMENT_STATUS_INFO[status].label, this.vesselFilter(), this.originFilter(), this.destinationFilter()]
      .filter((value) => value !== 'ALL').map((value) => sinDemo(value)).join(' · ');
  });

  readonly activeFilterCount = computed(
    () =>
      Number(this.statusFilter() !== 'ALL') +
      Number(this.vesselFilter() !== 'ALL') +
      Number(this.originFilter() !== 'ALL') +
      Number(this.destinationFilter() !== 'ALL'),
  );

  readonly filteredShipments = computed(() => {
    const status = this.statusFilter();
    return this.sinFiltroDeEstado().filter((item) => status === 'ALL' || item.status === status);
  });

  private readonly sinFiltroDeEstado = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const tab = this.activeTab();
    const vessel = this.vesselFilter();
    const origin = this.originFilter();
    const destination = this.destinationFilter();

    return this.shipments().filter((item) => {
      const matchesTab = inTab[tab](item);
      const matchesOrigin = origin === 'ALL' || item.originCity === origin;
      const matchesDestination =
        destination === 'ALL' || item.destinationCity === destination;
      const matchesVessel = vessel === 'ALL' || item.vessel === vessel;
      const matchesQuery =
        !query ||
        item.code.toLowerCase().includes(query) ||
        item.vessel.toLowerCase().includes(query) ||
        item.originCity.toLowerCase().includes(query) ||
        item.destinationCity.toLowerCase().includes(query);

      return (
        matchesTab &&
        matchesOrigin &&
        matchesDestination &&
        matchesVessel &&
        matchesQuery
      );
    });
  });

  constructor() {
    void this.loadShipments();
  }

  async loadShipments(): Promise<void> {
    this.loading.set(true);
    try {
      const shipments = await this.api.get<ApiShipment[]>('/cargas/mis-cargas');
      this.shipments.set(shipments.map((shipment) => mapApiShipment(shipment)));
      this.apiConnected.set(true);
      this.apiError.set(null);
    } catch (error) {
      this.shipments.set([]);
      this.apiConnected.set(false);
      this.apiError.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión caducó. Inicia sesión para consultar tus envíos.'
          : 'Comprueba tu conexión e inténtalo de nuevo.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  /** Un filtro con una sola opción no filtra nada; si ya está puesto, sigue visible para poder quitarlo. */
  canPick(options: string[], current: string): boolean {
    return options.length > 1 || current !== 'ALL';
  }

  setTab(tab: TrackingTab): void {
    if (tab !== this.activeTab()) this.statusFilter.set('ALL'); // ningún estado está en las dos listas
    this.activeTab.set(tab);
  }

  onSearchInput(event: CustomEvent<{ value?: string | null }>): void {
    this.searchQuery.set(event.detail.value ?? '');
  }

  openFilters(): void {
    this.filterModalOpen.set(true);
  }

  setStatusFilter(status: 'ALL' | MobileShipment['status']): void {
    this.statusFilter.set(status);
  }

  setVesselFilter(event: CustomEvent<{ value?: string | null }>): void {
    this.vesselFilter.set(event.detail.value || 'ALL');
  }

  setOriginFilter(event: CustomEvent<{ value?: string | null }>): void {
    this.originFilter.set(event.detail.value || 'ALL');
  }

  setDestinationFilter(event: CustomEvent<{ value?: string | null }>): void {
    this.destinationFilter.set(event.detail.value || 'ALL');
  }

  clearFilters(): void {
    this.statusFilter.set('ALL');
    this.vesselFilter.set('ALL');
    this.originFilter.set('ALL');
    this.destinationFilter.set('ALL');
  }

  resetSearch(): void {
    this.searchQuery.set('');
    this.clearFilters();
  }

  applyFilters(): void {
    this.filterModalOpen.set(false);
  }

  pedirPrecio(): void {
    void this.router.navigateByUrl('/cliente/cotizaciones');
  }

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id], {
      state: { returnUrl: this.router.url },
    });
  }
}
