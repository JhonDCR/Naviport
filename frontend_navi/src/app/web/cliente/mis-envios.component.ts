import { WebSkeletonComponent } from '../shared/ui/web-skeleton.component';
import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, Injectable, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { cubeOutline, downloadOutline, searchOutline } from 'ionicons/icons';
import { WebSessionService } from '../acceso/web-session.service';
import { downloadFile } from '../shared/ui/download-file';
import { PaginasComponent } from '../shared/ui/paginas.component';
import { arrivalNote, capital, dayLabel, normalize, portCity, shipmentDate, shipmentProgress, shipmentRoute, shipmentState, shipmentTone, type EnvioWeb } from './envio';
import { PanelEnvioComponent } from './panel-envio.component';
import { VacioComponent } from './vacio.component';

const pageSize = 10;
const options = [
  { value: 'todos', label: 'Todos' },
  { value: 'curso', label: 'En curso' },
  { value: 'retraso', label: 'Con retraso' },
  { value: 'entregados', label: 'Entregados' },
] as const;
type StatusFilter = (typeof options)[number]['value'];
const orders = [
  { value: 'llegada', label: 'Próxima llegada' },
  { value: 'reciente', label: 'Llegada más reciente' },
  { value: 'codigo', label: 'Contenedor' },
] as const;
type Order = (typeof orders)[number]['value'];
interface Filtros { search: string; status: StatusFilter; destination: string; order: Order }
const initialFilters: Filtros = { search: '', status: 'todos', destination: '', order: 'llegada' };

@Injectable({ providedIn: 'root' })
class ConsultaEnvios {
  readonly filters = linkedSignal({
    source: inject(WebSessionService).session,
    computation: () => initialFilters,
  });
}

function matches(row: { completed: boolean; delayed: boolean }, status: StatusFilter): boolean {
  switch (status) {
    case 'todos': return true;
    case 'curso': return !row.completed;
    case 'retraso': return row.delayed;
    case 'entregados': return row.completed;
  }
}

@Component({
  selector: 'app-mis-envios',
  imports: [DecimalPipe, WebSkeletonComponent, IonIcon, PaginasComponent, PanelEnvioComponent, RouterLink, VacioComponent],
  templateUrl: './mis-envios.component.html',
  styleUrl: './mis-envios.component.scss',
})
export class MisEnviosComponent {
  readonly loads = input.required<readonly EnvioWeb[] | null>();
  readonly error = input('');
  readonly retry = output<void>();
  readonly filters = inject(ConsultaEnvios).filters;
  readonly icons = { cubeOutline, downloadOutline, searchOutline };
  readonly orders = orders;
  readonly day = dayLabel;
  readonly capital = capital;
  /** Página actual; vuelve a la primera al cambiar la búsqueda o el filtro. */
  readonly page = linkedSignal({ source: this.filters, computation: () => 1 });
  readonly pageSize = pageSize;
  readonly exporting = signal(false);
  readonly exportError = signal('');
  private readonly panel = viewChild.required(PanelEnvioComponent);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly session = inject(WebSessionService).session;

  private readonly rows = computed(() => (this.loads() ?? []).map(({ viaje, ...load }) => ({
    ...load,
    route: shipmentRoute(viaje),
    origin: portCity(viaje.origen),
    departure: shipmentDate(viaje.salida),
    vessel: viaje.buque === 'N/A' ? null : viaje.buque,
    arrival: shipmentDate(viaje.llegadaEstimada),
    note: arrivalNote(shipmentDate(viaje.llegadaEstimada), viaje.estado),
    destination: portCity(viaje.destino),
    progress: shipmentProgress(viaje, shipmentDate(viaje.salida), shipmentDate(viaje.llegadaEstimada)),
    state: shipmentState(viaje),
    tone: shipmentTone(viaje),
    completed: viaje.estado === 'finalizado',
    delayed: viaje.estado === 'retrasado',
    searchable: normalize([load.codigoContenedor, viaje.buque, viaje.origen, viaje.destino]
      .filter((value) => value !== 'N/A').join(' ')),
  })).sort((a, b) => Number(a.completed) - Number(b.completed) || (a.completed ? (b.arrival ?? 0) - (a.arrival ?? 0)
    : (a.arrival ?? Number.MAX_SAFE_INTEGER) - (b.arrival ?? Number.MAX_SAFE_INTEGER))));

  readonly options = computed(() => options.map(option => ({
    ...option, count: this.rows().filter(row => matches(row, option.value)).length,
  })));

  /** Lo primero que interesa: qué llega ahora y cuántos van tarde. */
  readonly summary = computed(() => {
    const now = Date.now();
    const next = this.rows().find(row => !row.completed && row.arrival !== null && row.arrival >= now);
    const late = this.rows().filter(row => row.delayed).length;
    return [next && `Próxima llegada: ${next.codigoContenedor}, ${dayLabel(next.arrival)}`, late && `${late} con retraso`].filter(Boolean).join(' · ');
  });

  readonly visible = computed(() => {
    const { search, status, destination, order } = this.filters();
    const term = normalize(search.trim());
    const found = this.rows().filter((row) => matches(row, status) && row.searchable.includes(term) && (!destination || row.destination === destination));
    if (order === 'codigo') return found.sort((a, b) => a.codigoContenedor.localeCompare(b.codigoContenedor, 'es', { numeric: true }));
    return order === 'reciente' ? found.sort((a, b) => (b.arrival ?? 0) - (a.arrival ?? 0)) : found;
  });
  readonly pageRows = computed(() => this.visible().slice((this.page() - 1) * pageSize, this.page() * pageSize));
  readonly destinations = computed(() => [...new Set(this.rows().flatMap(row => row.destination ?? []))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly filtered = computed(() => Object.keys(initialFilters).some(key => key !== 'order'
    && this.filters()[key as keyof Filtros] !== initialFilters[key as keyof Filtros]));

  constructor() {
    const router = inject(Router);
    const route = inject(ActivatedRoute);
    // `?estado=` y `?buscar=` llegan desde Inicio o el buscador: se aplican una vez y se limpia la dirección.
    route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const status = options.find(({ value }) => value === params.get('estado'))?.value;
      const search = params.get('buscar');
      if (!status && search === null) return;
      this.filters.set({ ...initialFilters, status: status ?? 'todos', search: search ?? '' });
      void router.navigate([], { relativeTo: route, queryParams: {}, replaceUrl: true });
    });
  }

  async exportExcel(): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.exportError.set('');
    try {
      const { enviosExcel } = await import('./envios-excel');
      downloadFile(await enviosExcel(this.visible(), {
        client: this.session()?.usuario.nombre ?? '',
        filter: this.filterLabel(),
      }));
    } catch {
      this.exportError.set('No pudimos preparar el Excel. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(false);
    }
  }

  open(id: string): void {
    const load = this.loads()?.find(item => item.id === id);
    if (load) this.panel().abrir(load);
  }

  goTo(page: number): void {
    this.page.set(page);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.host.nativeElement.scrollIntoView({ block: 'start', behavior: still ? 'instant' : 'smooth' });
  }

  private filterLabel(): string {
    const { search, status, destination } = this.filters();
    return [options.find(option => option.value === status)?.label, destination && `Destino ${destination}`, search && `«${search}»`]
      .filter(Boolean).join(' · ');
  }

  search(search: string): void {
    this.filters.update((current) => ({ ...current, search }));
  }

  setDestination(destination: string): void {
    this.filters.update((current) => ({ ...current, destination }));
  }

  setOrder(value: string): void {
    const order = orders.find((item) => item.value === value)?.value ?? 'llegada';
    this.filters.update((current) => ({ ...current, order }));
  }

  choose(status: StatusFilter): void {
    this.filters.update((current) => ({ ...current, status }));
  }

  clear(): void {
    this.filters.set(initialFilters);
  }
}
