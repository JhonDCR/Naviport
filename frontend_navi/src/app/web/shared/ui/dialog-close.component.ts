import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, booleanAttribute, inject, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline } from 'ionicons/icons';

/**
 * Botón × de un `<dialog>`. Como primer hijo queda fijo en la esquina superior; con `inline` ocupa su
 * lugar en una cabecera flexible. Cierra igual que Esc: respeta a quien cancela el evento `cancel`.
 */
@Component({
  selector: 'app-dialog-close',
  imports: [IonIcon],
  encapsulation: ViewEncapsulation.None,
  template: `<button type="button" class="dialog-x" aria-label="Cerrar" title="Cerrar" (click)="close()"><ion-icon [icon]="icon" aria-hidden="true" /></button>`,
  styles: `
    app-dialog-close { position: sticky; z-index: 3; top: 0; display: block; height: 0; margin: 0 !important; }
    app-dialog-close[inline] { position: static; flex: none; height: auto; }
    app-dialog-close + h2, app-dialog-close + * h2 { padding-inline-end: 44px; }
    .dialog-x {
      position: absolute; top: calc(12px - var(--dialog-pad, 0px)); right: calc(12px - var(--dialog-pad, 0px));
      display: grid; place-items: center; width: 36px; height: 36px; min-height: 0; margin: 0; padding: 0;
      border: 0; border-radius: 10px; background: transparent; color: var(--g-muted); font-size: 1.3rem; cursor: pointer;
      transition: background-color 140ms, color 140ms;
    }
    [inline] > .dialog-x { position: static; }
    .dialog-x:hover { background: color-mix(in srgb, currentColor 14%, transparent); color: var(--g-ink); }
    .dialog-x:focus-visible { outline: var(--web-focus, 2px solid #004bc8); outline-offset: 1px; }
    @media (prefers-reduced-motion: reduce) { .dialog-x { transition: none; } }
  `,
})
export class DialogCloseComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly icon = closeOutline;
  /** También cierra al pulsar fuera; solo para ventanas de consulta, donde no se pierde nada escrito. */
  readonly outside = input(false, { transform: booleanAttribute });

  constructor() {
    const listener = new AbortController();
    inject(DestroyRef).onDestroy(() => listener.abort());
    afterNextRender(() => this.dialog?.addEventListener('click', event => {
      if (this.outside() && event.target === this.dialog && this.isBeyond(event)) this.close();
    }, { signal: listener.signal }));
  }

  close(): void {
    const dialog = this.dialog;
    if (dialog?.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  }

  private get dialog(): HTMLDialogElement | null {
    return this.host.nativeElement.closest('dialog');
  }

  private isBeyond({ clientX, clientY }: MouseEvent): boolean {
    const box = this.dialog!.getBoundingClientRect();
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
  }
}
