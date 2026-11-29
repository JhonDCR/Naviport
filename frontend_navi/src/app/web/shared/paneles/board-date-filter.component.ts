import { Component, computed, input, model } from '@angular/core';

export interface BoardDateRange {
  from: string;
  to: string;
}

export function invalidBoardRange({ from, to }: BoardDateRange): boolean {
  return !!from && !!to && from > to;
}

@Component({
  selector: 'app-board-date-filter',
  template: `
    <fieldset [disabled]="disabled()">
      <legend>Fecha de salida</legend>
      <label>Desde
        <input #from type="date" [value]="range().from" [max]="range().to"
          [attr.aria-invalid]="invalid()" (change)="setDate('from', from.value)">
      </label>
      <label>Hasta
        <input #to type="date" [value]="range().to" [min]="range().from"
          [attr.aria-invalid]="invalid()" (change)="setDate('to', to.value)">
      </label>
      @if (range().from || range().to) {
        <button type="button" (click)="range.set({ from: '', to: '' })">Quitar filtro</button>
      }
      @if (invalid()) {
        <p role="alert">La fecha final debe ser igual o posterior a la inicial.</p>
      }
    </fieldset>
  `,
  styles: `
    :host { display: block; margin-block: 12px 20px; }
    fieldset {
      display: flex; flex-wrap: wrap; align-items: end; gap: 8px 14px;
      min-inline-size: 0; margin: 0; padding: 10px 14px 14px;
      border: 1px solid var(--web-line); border-radius: var(--web-card-radius);
      background: var(--g-white);
    }
    legend, label { font-size: var(--web-small); font-weight: 600; }
    legend { padding-inline: 4px; }
    label { display: grid; gap: 4px; min-width: 0; }
    input, button {
      box-sizing: border-box; max-width: 100%; min-height: var(--web-control-height); padding: 6px 10px;
      color: var(--g-ink); background: var(--g-white); font: inherit;
      border: 1px solid var(--web-line); border-radius: var(--web-control-radius);
    }
    button { color: var(--web-link); cursor: pointer; }
    p { flex-basis: 100%; margin: 0; color: var(--web-warning-ink); font-size: var(--web-small); }
  `,
})
export class BoardDateFilterComponent {
  readonly disabled = input(false);
  readonly range = model.required<BoardDateRange>();
  readonly invalid = computed(() => invalidBoardRange(this.range()));

  setDate(key: keyof BoardDateRange, value: string): void {
    this.range.update((range) => ({ ...range, [key]: value }));
  }
}
