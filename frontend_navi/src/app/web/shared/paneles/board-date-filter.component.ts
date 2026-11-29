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
    :host { display: block; }
    fieldset {
      display: grid; gap: 10px;
      min-inline-size: 0; margin: 0; padding: 12px;
      border: 1px solid var(--board-line); border-radius: 0;
      background: var(--board-surface);
    }
    legend, label { font: 13px "Segoe UI", system-ui, sans-serif; font-weight: 600; }
    legend { padding-inline: 4px; color: var(--board-ink); }
    label { display: grid; gap: 4px; min-width: 0; }
    input, button {
      box-sizing: border-box; width: 100%; max-width: 100%; min-height: 36px; padding: 6px 8px;
      color: var(--board-ink); background: var(--board-surface); font: inherit;
      border: 1px solid var(--board-line); border-radius: 2px;
    }
    button { color: var(--board-ink); cursor: pointer; }
    p { margin: 0; color: var(--web-warning-ink); font: 13px "Segoe UI", system-ui, sans-serif; }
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
