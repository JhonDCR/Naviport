import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonCard,
  IonCardContent,
  IonIcon,
  IonModal,
  IonProgressBar,
  IonSearchbar,
  IonSelect,
  IonSelectOption,
} from '@ionic/angular';
import { MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { ApiShipment, mapApiShipment } from '../client-shipment.mapper';

@Component({
  selector: 'app-seguimiento',
  templateUrl: './seguimiento.page.html',
  styleUrls: ['./seguimiento.page.scss'],
  imports: [
    IonSearchbar,
    IonCard,
    IonCardContent,
    IonBadge,
    IonProgressBar,
    IonIcon,
    IonModal,
    IonSelect,
    IonSelectOption,
  ],
})
export class SeguimientoPage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly shipments = signal<MobileShipment[]>([]);
  readonly loading = signal(true);
  readonly apiConnected = signal(false);
  readonly apiError = signal<string | null>(null);
  readonly activeTab = signal<'en_curso' | 'completados'>('en_curso');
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
      const matchesTab =
        tab === 'en_curso' ? item.status !== 'ENTREGADO' : item.status === 'ENTREGADO';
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
      this.shipments.set(shipments.map(mapApiShipment));
      this.apiConnected.set(true);
      this.apiError.set(null);
    } catch (error) {
      this.shipments.set([]);
      this.apiConnected.set(false);
      this.apiError.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión caducó. Inicia sesión para consultar tus embarques.'
          : 'No se pudieron cargar tus embarques. Comprueba tu conexión e inténtalo de nuevo.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  setTab(tab: 'en_curso' | 'completados'): void {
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

  applyFilters(): void {
    this.filterModalOpen.set(false);
  }

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id], {
      state: { returnUrl: this.router.url },
    });
  }
}
