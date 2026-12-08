import { Component, DestroyRef, inject, input, signal } from '@angular/core';

const visibleMs = 4500;

/** Aviso breve que se oculta solo. Créalo en un contexto de inyección (campo de un componente). */
export class TimedNotice {
  private timer?: ReturnType<typeof setTimeout>;
  readonly message = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  show(message: string): void {
    clearTimeout(this.timer);
    this.message.set(message);
    this.timer = setTimeout(() => this.message.set(''), visibleMs);
  }

  clear(): void {
    clearTimeout(this.timer);
    this.message.set('');
  }
}

/** Presenta un `TimedNotice` en la esquina inferior; la región `status` lo anuncia a lectores de pantalla. */
@Component({
  selector: 'app-web-toast',
  template: `<p role="status" [class.visible]="!!notice().message()">{{ notice().message() }}</p>`,
  styles: `
    p { position: fixed; z-index: 30; inset: auto 20px 20px auto; max-width: min(360px, calc(100vw - 40px));
      margin: 0; padding: 0; pointer-events: none; opacity: 0; transform: translateY(6px);
      transition: opacity var(--web-motion, 160ms) ease-out, transform var(--web-motion, 160ms) ease-out; }
    p.visible { padding: 10px 16px; border: 1px solid var(--g-line); border-radius: var(--web-control-radius, 8px);
      background: var(--g-white); color: var(--g-ink); box-shadow: var(--web-overlay-shadow); opacity: 1; transform: none; }
    @media (prefers-reduced-motion: reduce) { p { transition: none; transform: none; } }
  `,
})
export class WebToastComponent {
  readonly notice = input.required<TimedNotice>();
}
