import { Component, computed, input, signal } from '@angular/core';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from './board-date-filter.component';
import { tripRoute, tripStatusLabels, type Trip } from './board-data';

type TripState = Trip['estado'];
interface BoardSelection { label: string; codes: string[] }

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

/**
 * Filtros del tablero. Con `compact` se muestran en una sola fila (etiqueta dentro de cada control),
 * pensada para la barra del editor y la vista; sin él conservan el formato de formulario.
 */
@Component({
  selector: 'app-board-filters',
  imports: [BoardDateFilterComponent],
  host: { '[class.is-compact]': 'compact()' },
  template: `
    @let state = filters();
    <app-board-date-filter [compact]="compact()" [range]="state.range()" (rangeChange)="state.range.set($event); state.selection.set(null)" />
    <label class="g-control"><span class="control-label">Ruta</span>
      <select #route [value]="state.route()" (change)="state.route.set(route.value); state.selection.set(null)">
        <option value="">{{ compact() ? 'Todas' : 'Todas las rutas' }}</option>
        @for (name of routes(); track name) { <option [value]="name">{{ name }}</option> }
      </select>
    </label>
    <label class="g-control"><span class="control-label">{{ compact() ? 'Estado' : 'Estado del viaje' }}</span>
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
    @if (!compact() || state.active()) {
      <button type="button" class="g-button g-button-secondary clear" [disabled]="!state.active()" (click)="state.reset()">{{ compact() ? 'Limpiar' : 'Limpiar filtros' }}</button>
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: end; gap: 10px 14px; }
    .g-control { min-width: 11rem; }
    .selection { display: inline-flex; align-items: center; gap: 6px; margin: 0; padding: 6px 10px;
      border: 1px solid var(--g-line); border-radius: var(--web-control-radius); font-size: .82rem; }
    .selection button { border: 0; background: none; color: inherit; font-size: 1rem; cursor: pointer; }

    /* Fila compacta: controles de 34 px con la etiqueta dentro, sin restar altura al lienzo. */
    :host(.is-compact) { flex-wrap: wrap; align-items: center; gap: 8px; }
    :host(.is-compact) .g-control {
      display: inline-flex; align-items: center; gap: 6px; min-width: 0; height: 34px; margin: 0; padding: 0 4px 0 10px;
      border: 1px solid var(--g-line); border-radius: 8px; background: var(--g-white);
      transition: border-color 120ms ease-out;
    }
    :host(.is-compact) .g-control:hover, :host(.is-compact) .g-control:focus-within { border-color: color-mix(in srgb, var(--web-link) 45%, var(--g-line)); }
    :host(.is-compact) .control-label { color: var(--g-muted); font-size: .76rem; font-weight: 600; white-space: nowrap; }
    :host(.is-compact) select {
      min-width: 0; max-width: 11rem; height: 30px; min-height: 0; padding: 0 22px 0 2px; border: 0; background-color: transparent;
      color: var(--g-ink); font-size: .82rem; font-weight: 600; box-shadow: none;
    }
    :host(.is-compact) select:focus-visible { outline: none; }
    :host(.is-compact) .selection { height: 34px; box-sizing: border-box; padding-block: 0; border-radius: 8px; }
    :host(.is-compact) .clear {
      min-height: 34px; height: 34px; padding: 0 10px; border-color: transparent; background: none; color: var(--web-link); font-size: .82rem;
    }
    :host(.is-compact) .clear:hover { background: color-mix(in srgb, var(--web-link) 9%, transparent); }
    @media (prefers-reduced-motion: reduce) { :host(.is-compact) .g-control { transition: none; } }
  `,
})
export class BoardFiltersComponent {
  readonly filters = input.required<BoardFilters>();
  readonly compact = input(false);
  readonly trips = input.required<readonly Trip[]>();
  readonly routes = computed(() => [...new Set(this.trips().map(tripRoute))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly stateChoices = (Object.keys(tripStatusLabels) as TripState[]).map(key => ({ key, label: tripStatusLabels[key] }));

  setState(value: string): void {
    const state = this.stateChoices.find(choice => choice.key === value)?.key ?? '';
    this.filters().state.set(state);
    this.filters().selection.set(null);
  }
}
