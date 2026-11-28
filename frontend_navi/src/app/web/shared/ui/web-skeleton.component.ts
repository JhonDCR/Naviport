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
    section { padding: var(--web-card-padding); border: 1px solid var(--web-line); border-radius: var(--web-card-radius); background: var(--g-white); }
    span { display: block; margin-bottom: 12px; font-size: var(--web-small); color: var(--g-muted); }
    div { display: grid; gap: 10px; }
    i { display: block; height: 16px; width: 88%; border-radius: 4px; background: var(--g-line); opacity: .55; animation: nav-web-pulse 1.2s ease-in-out infinite alternate; }
    i:nth-child(even) { width: 67%; }
    .chart i { width: 100%; height: 136px; }
    @keyframes nav-web-pulse { from { opacity: .38; } to { opacity: .72; } }
    @media (prefers-reduced-motion: reduce) { i { animation: none; } }
  `,
})
export class WebSkeletonComponent {
  readonly label = input.required<string>();
  readonly kind = input<'table' | 'chart'>('table');
}
