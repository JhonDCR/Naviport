import { Component, input } from '@angular/core';

@Component({
  selector: 'app-web-skeleton',
  template: `
    <section role="status" [class.chart]="kind() === 'chart'">
      <span>{{ label() }}</span>
      <div aria-hidden="true">
        @for (row of (kind() === 'chart' ? [1] : [1, 2, 3, 4]); track row) { <i></i> }
      </div>
    </section>
  `,
  styles: `
    :host { display: block; }
    section { padding: 16px; border: 1px solid var(--board-line); border-radius: 0; background: var(--board-surface); }
    span { display: block; margin-bottom: 12px; font: 13px "Segoe UI", system-ui, sans-serif; color: var(--board-muted); }
    div { display: grid; gap: 10px; }
    i { display: block; height: 16px; width: 88%; border-radius: 0; background: var(--board-line); opacity: .7; }
    i:nth-child(even) { width: 67%; }
    .chart i { width: 100%; height: 136px; }
  `,
})
export class WebSkeletonComponent {
  readonly label = input.required<string>();
  readonly kind = input<'table' | 'chart'>('table');
}
