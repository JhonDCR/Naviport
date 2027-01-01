import { Component, computed, input } from '@angular/core';
import { visualCatalog, type Board } from './board-layout';

/** Celdas de la miniatura: dos filas de cuatro. Una visualización ancha ocupa dos. */
const previewCells = 8;

/** Primeras visualizaciones que caben en la miniatura, para que todas las tarjetas tengan el mismo alto. */
export function boardPreview(board: Board): Board['widgets'] {
  let used = 0;
  return board.widgets.filter(widget => {
    const span = widget.width > 4 ? 2 : 1;
    if (used + span > previewCells) return false;
    used += span;
    return true;
  });
}

/** Miniatura de un tablero. Dentro de un elemento `.card` se anima al pasar el puntero. */
@Component({
  selector: 'app-board-preview',
  template: `
    @for (widget of widgets(); track widget.id) {
      <svg viewBox="0 0 48 30" [class.is-wide]="widget.width > 4"><path [attr.d]="visuals[widget.kind].miniature" /></svg>
    } @empty { <span>Sin contenido</span> }
  `,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host { display: grid; flex: none; grid-template-columns: repeat(4, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); grid-auto-flow: dense; gap: 8px; block-size: 144px; padding: 12px; border-radius: var(--web-control-radius); background: var(--board-canvas); }
    svg { box-sizing: border-box; width: 100%; height: 100%; padding: 10px; border: 1px solid var(--g-line); border-radius: 8px; background: var(--g-white); fill: none; stroke: var(--web-link); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; transition: translate 220ms ease-out; }
    .is-wide { grid-column: span 2; }
    span { grid-column: 1 / -1; grid-row: 1 / -1; align-self: center; color: var(--g-muted); font-size: .85rem; text-align: center; }
    @media (hover: hover) and (prefers-reduced-motion: no-preference) {
      :host-context(.card:hover) svg { translate: 0 -3px; }
      :host-context(.card:hover) svg:nth-child(2n) { transition-delay: 40ms; }
      :host-context(.card:hover) svg:nth-child(3n) { transition-delay: 80ms; }
    }
  `,
})
export class BoardPreviewComponent {
  readonly board = input.required<Board>();
  readonly visuals = visualCatalog;
  readonly widgets = computed(() => boardPreview(this.board()));
}
