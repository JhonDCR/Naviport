import { Component, ElementRef, signal, viewChild } from '@angular/core';
import { DialogCloseComponent } from './dialog-close.component';

export interface Confirmation {
  title: string;
  message: string;
  /** Consecuencias que el usuario debe conocer antes de aceptar. */
  effects?: readonly string[];
  accept: string;
  /** Salida segura; por defecto «Volver». Mejor un verbo que diga qué se conserva («Seguir editando»). */
  stay?: string;
  tone?: 'danger' | 'primary';
}

/**
 * Confirmación de una acción importante (sustituye al `confirm()` del navegador). `ask` espera la respuesta;
 * la `X`, Esc y la salida segura equivalen a «no»; solo `accept` resuelve `true`.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-message" (close)="closed()">
      <app-dialog-close />
      @if (request(); as ask) {
        <h2 id="confirm-title">{{ ask.title }}</h2>
        <div id="confirm-message">
          <p>{{ ask.message }}</p>
          @if (ask.effects?.length) {
            <ul>@for (effect of ask.effects; track effect) { <li>{{ effect }}</li> }</ul>
          }
        </div>
        <footer>
          <button type="button" class="g-button g-button-secondary" autofocus (click)="finish(false)">{{ ask.stay ?? 'Volver' }}</button>
          <button type="button" class="g-button" [class.g-button-danger]="ask.tone === 'danger'" (click)="finish(true)">{{ ask.accept }}</button>
        </footer>
      }
    </dialog>
  `,
  // Con `:host` ganan a las reglas generales de `.web-dialog` (antes el margen del título y del pie no se aplicaba).
  styles: `
    :host .web-dialog h2 { margin: 0 0 8px; }
    ul { display: grid; gap: 6px; margin: 12px 0 0; padding: 12px 14px 12px 30px; border-radius: var(--web-control-radius); background: var(--web-status-pending-bg); color: var(--web-status-pending); font-size: .85rem; line-height: 1.5; }
    :host .web-dialog footer { margin-top: 20px; }
  `,
})
export class ConfirmDialogComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private settle?: (accepted: boolean) => void;
  readonly request = signal<Confirmation | null>(null);

  ask(request: Confirmation): Promise<boolean> {
    this.settle?.(false);
    this.request.set(request);
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    return new Promise(resolve => { this.settle = resolve; });
  }

  finish(accepted: boolean): void {
    this.settle?.(accepted);
    this.settle = undefined;
    this.dialog().nativeElement.close();
  }

  closed(): void {
    this.settle?.(false);
    this.settle = undefined;
    this.request.set(null);
  }
}
