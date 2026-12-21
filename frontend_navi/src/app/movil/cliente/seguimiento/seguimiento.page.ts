import { DecimalPipe } from '@angular/common';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonBadge, IonIcon, IonModal, IonSearchbar, IonSelect, IonSelectOption } from '@ionic/angular';
import { EsDemoPipe, SinDemoPipe } from '../../demo.pipe';
import { MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { ApiShipment, SHIPMENT_STATUS_INFO, SHIPMENT_STATUS_ORDER, mapApiShipment } from '../client-shipment.mapper';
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
  imports: [AyudaComponent, IonSearchbar, IonBadge, IonIcon, IonModal, IonSelect, IonSelectOption, EsDemoPipe, SinDemoPipe, DecimalPipe],
})
export class SeguimientoPage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadShipments();
  }

  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly statusInfo = SHIPMENT_STATUS_INFO;
  readonly statusOrder = SHIPMENT_STATUS_ORDER;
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

  readonly statusFilterHint = computed(() => {
    const status = this.statusFilter();
    return status === 'ALL' ? 'Muestra envíos en cualquier estado.' : SHIPMENT_STATUS_INFO[status].hint;
  });
  readonly inProgressCount = computed(
    () => this.shipments().filter((item) => item.status !== 'ENTREGADO').length,
  );
  readonly delayedCount = computed(
    () => this.shipments().filter(inTab.retrasados).length,
  );
  readonly deliveredCount = computed(
    () => this.shipments().filter((item) => item.status === 'ENTREGADO').length,
  );

  readonly activeFilterCount = computed(
    () =>
      Number(this.statusFilter() !== 'ALL') +
      Number(this.vesselFilter() !== 'ALL') +
      Number(this.originFilter() !== 'ALL') +
      Number(this.destinationFilter() !== 'ALL'),
  );

  readonly filteredShipments = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const tab = this.activeTab();
    const status = this.statusFilter();
    const vessel = this.vesselFilter();
    const origin = this.originFilter();
    const destination = this.destinationFilter();

    return this.shipments().filter((item) => {
      const matchesTab = inTab[tab](item);
      const matchesOrigin = origin === 'ALL' || item.originCity === origin;
      const matchesDestination =
        destination === 'ALL' || item.destinationCity === destination;
      const matchesVessel = vessel === 'ALL' || item.vessel === vessel;
      const matchesStatus = status === 'ALL' || item.status === status;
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
        matchesStatus &&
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
          : 'No se pudieron cargar tus envíos. Comprueba tu conexión e inténtalo de nuevo.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  setTab(tab: TrackingTab): void {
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

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id], {
      state: { returnUrl: this.router.url },
    });
  }
}
