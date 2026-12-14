import { Component, computed, input, model, signal } from '@angular/core';
import { DialogCloseComponent } from '../ui/dialog-close.component';

export interface BoardDateRange {
  from: string;
  to: string;
}

export function invalidBoardRange({ from, to }: BoardDateRange): boolean {
  return !!from && !!to && from > to;
}

const dateLocale = 'es-EC';
const displayDay = new Intl.DateTimeFormat(dateLocale, { dateStyle: 'medium', timeZone: 'UTC' });
const displayMonth = new Intl.DateTimeFormat(dateLocale, { year: 'numeric', month: 'long', timeZone: 'UTC' });
const today = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Guayaquil' });
const dayLabels = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const iso = (value: Date) => value.toISOString().slice(0, 10);

@Component({
  selector: 'app-board-date-filter',
  imports: [DialogCloseComponent],
  host: { '[class.is-compact]': 'compact()' },
  template: `
    <fieldset [disabled]="disabled()">
      <legend>Fecha de salida</legend>
      <div class="fields">
        <button type="button" aria-haspopup="dialog" (click)="open('from', calendar)">Desde <span>{{ label(range().from) }}</span></button>
        <button type="button" aria-haspopup="dialog" (click)="open('to', calendar)">Hasta <span>{{ label(range().to) }}</span></button>
        @if (!compact() && (range().from || range().to)) {
          <button type="button" (click)="range.set({ from: '', to: '' })">Quitar filtro</button>
        }
      </div>
      @if (invalid()) {
        <p role="alert">La fecha final debe ser igual o posterior a la inicial.</p>
      }
    </fieldset>
    <dialog #calendar class="range-calendar" aria-label="Seleccionar fecha del rango">
      <header><strong>{{ field() === 'from' ? 'Fecha inicial' : 'Fecha final' }}</strong>
        <app-dialog-close inline outside />
      </header>
      <div class="calendar-nav">
        <button type="button" aria-label="Mes anterior" (click)="shift(-1)">‹</button>
        <span aria-live="polite">{{ monthName() }}</span>
        <button type="button" aria-label="Mes siguiente" (click)="shift(1)">›</button>
      </div>
      <div class="calendar-days" role="group" aria-label="Días del mes">
        @for (name of weekdays; track name) { <small aria-hidden="true">{{ name }}</small> }
        @for (day of days(); track $index) {
          @if (day) {
            <button type="button" [attr.aria-label]="label(day.date)" [attr.aria-pressed]="day.date === range()[field()]"
              [class.in-range]="range().from && range().to && day.date >= range().from && day.date <= range().to"
              (click)="choose(day.date, calendar)">{{ day.number }}</button>
          } @else { <span aria-hidden="true"></span> }
        }
      </div>
    </dialog>
  `,
  styles: `
    :host { display: block; }
    fieldset {
      display: grid; gap: 6px;
      min-inline-size: 0; margin: 0; padding: 0;
      border: 0;
      background: transparent;
    }
    legend {
      padding: 0;
      font-size: var(--web-small, 13px);
      font-weight: 600;
      color: var(--g-ink, var(--board-ink));
    }
    .fields { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    button {
      box-sizing: border-box; width: 100%; max-width: 100%; min-height: 36px; padding: 6px 8px;
      color: var(--board-ink); background: var(--board-surface); font: inherit;
      border: 1px solid var(--board-line); border-radius: 2px;
      cursor: pointer;
    }
    .fields button {
      display: inline-flex; align-items: center; gap: 6px; width: auto;
      min-height: 40px; padding: 7px 10px;
      border: 1px solid var(--g-line, var(--board-line)); border-radius: 8px;
      background: var(--g-white, var(--board-surface)); color: var(--g-ink, var(--board-ink));
      font-size: var(--web-small, 13px);
    }
    .fields span { display: inline; font-weight: 600; }
    .range-calendar { width: min(330px, calc(100% - 24px)); border: 1px solid var(--board-line); border-radius: 14px;
      padding: 18px; box-shadow: var(--web-overlay-shadow); background: var(--board-surface); color: var(--board-ink); }
    .range-calendar::backdrop { background: rgb(12 20 32 / 36%); }
    .range-calendar header, .calendar-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
    .range-calendar header button, .calendar-nav button { width: auto; }
    .calendar-nav span { display: inline-block; font-weight: 600; }
    .calendar-nav span::first-letter { text-transform: uppercase; }
    .calendar-nav button { min-width: 36px; border-radius: 9px; }
    .calendar-days small { padding-block: 4px; color: var(--g-muted); font-size: .74rem; }
    .calendar-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); text-align: center; gap: 3px; }
    .calendar-days button { aspect-ratio: 1; padding: 2px; border-color: transparent; border-radius: 9px; font-size: .88rem; font-variant-numeric: tabular-nums; }
    .calendar-days button:hover { background: var(--board-selected); }
    .calendar-days button.in-range { background: var(--board-selected); }
    .calendar-days button[aria-pressed='true'] { border-color: transparent; background: var(--web-action); color: #fff; font-weight: 700; }
    p { margin: 0; color: var(--web-warning-ink); font: 13px "Segoe UI", system-ui, sans-serif; }

    /* Modo compacto: sin leyenda visible; dos botones de 34 px dentro de la fila de filtros. */
    :host(.is-compact) legend { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    :host(.is-compact) .fields { flex-wrap: nowrap; gap: 8px; }
    :host(.is-compact) .fields button {
      min-height: 34px; height: 34px; padding: 0 10px; border-radius: 8px; color: var(--g-muted); font-size: .76rem; font-weight: 600;
      transition: border-color 120ms ease-out;
    }
    :host(.is-compact) .fields button:hover { border-color: color-mix(in srgb, var(--web-link) 45%, var(--g-line)); }
    :host(.is-compact) .fields span { color: var(--g-ink); font-size: .82rem; }
    @media (prefers-reduced-motion: reduce) { :host(.is-compact) .fields button { transition: none; } }
  `,
})
export class BoardDateFilterComponent {
  readonly disabled = input(false);
  readonly compact = input(false);
  readonly range = model.required<BoardDateRange>();
  readonly invalid = computed(() => invalidBoardRange(this.range()));
  readonly field = signal<keyof BoardDateRange>('from');
  readonly weekdays = dayLabels;
  private readonly month = signal(new Date());
  readonly monthName = computed(() => displayMonth.format(this.month()));
  readonly days = computed(() => {
    const year = this.month().getUTCFullYear();
    const month = this.month().getUTCMonth();
    const start = new Date(Date.UTC(year, month, 1));
    const offset = (start.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Array.from({ length: count + offset }, (_, index) => {
      const day = index - offset + 1;
      return day > 0 ? { number: day, date: iso(new Date(Date.UTC(year, month, day))) } : null;
    });
  });

  label(value: string): string { return value ? displayDay.format(new Date(value + 'T12:00:00Z')) : 'Sin fecha'; }

  open(key: keyof BoardDateRange, dialog: HTMLDialogElement): void {
    this.field.set(key);
    const range = this.range();
    this.month.set(new Date((range[key] || range.from || range.to || today.format(Date.now())) + 'T12:00:00Z'));
    dialog.showModal();
  }

  shift(offset: number): void {
    const current = this.month();
    this.month.set(new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1)));
  }

  choose(date: string, dialog: HTMLDialogElement): void {
    this.range.update(range => ({ ...range, [this.field()]: date }));
    dialog.close();
  }
}
