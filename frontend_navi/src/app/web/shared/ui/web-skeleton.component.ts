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
    section { padding: 20px; border: 1px solid var(--web-line); border-radius: var(--web-card-radius); background: var(--navi-surface-card); }
    span { display: block; margin-bottom: 14px; font-size: .84rem; color: var(--navi-text-secundario); }
    div { display: grid; gap: 12px; }
    i { display: block; height: 14px; width: 88%; border-radius: 7px; background: var(--web-line); opacity: .6; animation: skeleton-pulse 1.2s ease-in-out infinite alternate; }
    i:nth-child(even) { width: 67%; }
    .chart i { width: 100%; height: 136px; border-radius: 10px; }
    @keyframes skeleton-pulse { to { opacity: .28; } }
    @media (prefers-reduced-motion: reduce) { i { animation: none; } }
  `,
})
export class WebSkeletonComponent {
  readonly label = input.required<string>();
  readonly kind = input<'table' | 'chart'>('table');
}
