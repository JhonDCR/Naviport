import { Component, computed, input, signal } from '@angular/core';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from './board-date-filter.component';
import { tripRoute, tripStatusLabels, type Trip } from './board-data';

export type TripState = Trip['estado'];
export interface BoardSelection { label: string; codes: string[] }

const emptyRange: BoardDateRange = { from: '', to: '' };

/** Estado de filtros de un tablero. Lo comparten el editor de Administración y el visor de Gerencia. */
export class BoardFilters {
  readonly range = signal<BoardDateRange>(emptyRange);
  readonly route = signal('');
  readonly state = signal<TripState | ''>('');
  /** Selección hecha al pulsar un punto de una gráfica (filtro cruzado). */
  readonly selection = signal<BoardSelection | null>(null);
  readonly invalidRange = computed(() => invalidBoardRange(this.range()));
  readonly active = computed(() => Boolean(this.route() || this.state() || this.range().from || this.range().to || this.selection()));

  apply(trips: readonly Trip[]): Trip[] {
    const route = this.route();
    const state = this.state();
    const codes = this.selection()?.codes;
    return trips.filter(trip => (!route || tripRoute(trip) === route) && (!state || trip.estado === state)
      && (!codes || codes.includes(trip.codigo)));
  }

  reset(): void {
    this.range.set(emptyRange);
    this.route.set('');
    this.state.set('');
    this.selection.set(null);
  }
}

@Component({
  selector: 'app-board-filters',
  imports: [BoardDateFilterComponent],
  template: `
    @let state = filters();
    <app-board-date-filter [range]="state.range()" (rangeChange)="state.range.set($event); state.selection.set(null)" />
    <label class="g-control">Ruta
      <select #route [value]="state.route()" (change)="state.route.set(route.value); state.selection.set(null)">
        <option value="">Todas las rutas</option>
        @for (name of routes(); track name) { <option [value]="name">{{ name }}</option> }
      </select>
    </label>
    <label class="g-control">Estado del viaje
      <select #status (change)="setState(status.value)">
        <option value="" [selected]="!state.state()">Todos</option>
        @for (choice of stateChoices; track choice.key) {
          <option [value]="choice.key" [selected]="state.state() === choice.key">{{ choice.label }}</option>
        }
      </select>
    </label>
    @if (state.selection(); as selection) {
      <p class="selection" role="status">Selección: <strong>{{ selection.label }}</strong>
        <button type="button" (click)="state.selection.set(null)" [attr.aria-label]="'Quitar selección ' + selection.label">×</button></p>
    }
    <button type="button" class="g-button g-button-secondary" [disabled]="!state.active()" (click)="state.reset()">Limpiar filtros</button>
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: end; gap: 10px 14px; }
    .g-control { min-width: 11rem; }
    .selection { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 6px 10px;
      border: 1px solid var(--g-line); border-radius: var(--web-control-radius); font-size: .82rem; }
    .selection button { border: 0; background: none; color: inherit; font-size: 1rem; cursor: pointer; }
  `,
})
export class BoardFiltersComponent {
  readonly filters = input.required<BoardFilters>();
  readonly trips = input.required<readonly Trip[]>();
  readonly routes = computed(() => [...new Set(this.trips().map(tripRoute))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly stateChoices = (Object.keys(tripStatusLabels) as TripState[]).map(key => ({ key, label: tripStatusLabels[key] }));

  setState(value: string): void {
    const state = this.stateChoices.find(choice => choice.key === value)?.key ?? '';
    this.filters().state.set(state);
    this.filters().selection.set(null);
  }
}
