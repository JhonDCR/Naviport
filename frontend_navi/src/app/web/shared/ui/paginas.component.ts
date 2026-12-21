import { Component, type Signal, computed, input, linkedSignal, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronBack, chevronForward } from 'ionicons/icons';

/** Paginación de una lista: rango visible y páginas cercanas. Con una sola página muestra únicamente el total. */
@Component({
  selector: 'app-paginas',
  imports: [IonIcon],
  template: `
    <p role="status">{{ label() }}</p>
    @if (pages() > 1) {
      <nav aria-label="Páginas">
        <button type="button" aria-label="Página anterior" [disabled]="page() === 1" (click)="pageChange.emit(page() - 1)"><ion-icon [icon]="icons.chevronBack" aria-hidden="true" /></button>
        @for (item of items(); track $index) {
          @if (item) {
            <button type="button" [attr.aria-label]="'Página ' + item" [attr.aria-current]="item === page() ? 'page' : null" (click)="pageChange.emit(item)">{{ item }}</button>
          } @else { <span aria-hidden="true">…</span> }
        }
        <button type="button" aria-label="Página siguiente" [disabled]="page() === pages()" (click)="pageChange.emit(page() + 1)"><ion-icon [icon]="icons.chevronForward" aria-hidden="true" /></button>
      </nav>
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; padding-top: 16px; color: var(--g-muted); font-size: .85rem; }
    nav { display: flex; align-items: center; gap: 2px; }
    button { display: grid; place-items: center; min-width: 36px; height: 36px; padding: 0 6px; border: 0; border-radius: 9px; background: transparent; color: var(--g-ink); font: inherit; font-variant-numeric: tabular-nums; cursor: pointer; transition: background-color 140ms, color 140ms; }
    button:hover:not(:disabled, [aria-current]) { background: color-mix(in srgb, var(--g-ink) 8%, transparent); }
    button[aria-current] { background: var(--web-button); color: var(--web-button-ink); font-weight: 600; cursor: default; }
    button:disabled { opacity: .35; cursor: default; }
    span { min-width: 22px; text-align: center; }
    @media (max-width: 560px) { :host { flex-direction: column; } }
  `,
})
export class PaginasComponent {
  readonly page = input.required<number>();
  readonly total = input.required<number>();
  readonly size = input.required<number>();
  readonly unit = input.required<string>();
  readonly pageChange = output<number>();
  readonly icons = { chevronBack, chevronForward };
  readonly pages = computed(() => Math.max(1, Math.ceil(this.total() / this.size())));
  readonly label = computed(() => {
    // «1 mantenimiento», no «1 mantenimientos».
    if (this.total() === 1) return `1 ${singular(this.unit())}`;
    if (this.pages() === 1) return `${this.total()} ${this.unit()}`;
    const first = (this.page() - 1) * this.size() + 1;
    const last = Math.min(this.total(), this.page() * this.size());
    return `${first}–${last} de ${this.total()} ${this.unit()}`;
  });
  /** Primera, última y vecinas de la actual; `0` marca un salto. */
  readonly items = computed(() => {
    const current = this.page();
    const last = this.pages();
    const shown = [...new Set([1, current - 1, current, current + 1, last])].filter(page => page >= 1 && page <= last);
    return shown.flatMap((page, index) => index && page - shown[index - 1] > 1 ? [0, page] : [page]);
  });
}

/** Divide `rows` en páginas; vuelve a la primera cuando cambia la cantidad de filas. */
export function paginate<T>(rows: Signal<readonly T[]>, size: number) {
  const page = linkedSignal({ source: () => rows().length, computation: () => 1 });
  return { page, size, total: computed(() => rows().length), rows: computed(() => rows().slice((page() - 1) * size, page() * size)) };
}

/** Singular de las unidades de las listas: «inspecciones» → «inspección», «cargas» → «carga». */
export function singular(unit: string): string {
  if (unit.endsWith('iones')) return unit.slice(0, -5) + 'ión';
  return unit.endsWith('s') ? unit.slice(0, -1) : unit;
}
