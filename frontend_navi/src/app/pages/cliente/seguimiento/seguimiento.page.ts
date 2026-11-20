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
} from '@ionic/angular';
import { CLIENT_SHIPMENTS_MOCK } from '../../../shared/mock-data';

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
  ],
})
export class SeguimientoPage {
  private readonly router = inject(Router);

  readonly shipments = signal(CLIENT_SHIPMENTS_MOCK);
  readonly activeTab = signal<'en_curso' | 'completados'>('en_curso');
  readonly searchQuery = signal('');
  readonly filterModalOpen = signal(false);
  readonly statusFilter = signal<'ALL' | 'EN RUTA' | 'EN ADUANA' | 'ENTREGADO'>('ALL');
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

  setTab(tab: 'en_curso' | 'completados'): void {
    this.activeTab.set(tab);
  }

  onSearchInput(event: CustomEvent<{ value?: string | null }>): void {
    this.searchQuery.set(event.detail.value ?? '');
  }

  openFilters(): void {
    this.filterModalOpen.set(true);
  }

  setStatusFilter(status: 'ALL' | 'EN RUTA' | 'EN ADUANA' | 'ENTREGADO'): void {
    this.statusFilter.set(status);
  }

  setVesselFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.vesselFilter.set(value || 'ALL');
  }

  setOriginFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.originFilter.set(value || 'ALL');
  }

  setDestinationFilter(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.destinationFilter.set(value || 'ALL');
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
    void this.router.navigate(['/cliente/detalle', id]);
  }
}
