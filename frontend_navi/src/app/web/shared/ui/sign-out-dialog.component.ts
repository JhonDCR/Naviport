import { Component, ElementRef, output, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { doorOutline } from './web-icons';
import { DialogCloseComponent } from './dialog-close.component';

/** Confirmación de salida. Esc, la `X`, «Mantener sesión» y un clic fuera la cierran; solo «Cerrar sesión» emite `confirmed`. */
@Component({
  selector: 'app-sign-out-dialog',
  imports: [DialogCloseComponent, IonIcon],
  template: `
    <dialog #dialog aria-labelledby="sign-out-title" aria-describedby="sign-out-detail" (click)="$event.target === dialog && dialog.close()">
      <app-dialog-close />
      <div>
        <ion-icon [icon]="icon" aria-hidden="true" />
        <h2 id="sign-out-title">¿Cerrar sesión?</h2>
        <p id="sign-out-detail">Tendrás que volver a ingresar en este equipo.</p>
        <footer>
          <button type="button" class="stay" autofocus (click)="dialog.close()">Mantener sesión</button>
          <button type="button" class="leave" (click)="dialog.close(); confirmed.emit()">Cerrar sesión</button>
        </footer>
      </div>
    </dialog>
  `,
  styles: `
    :host { display: contents; }
    dialog {
      width: min(340px, calc(100vw - 32px)); margin: auto; padding: 0; border: 1px solid var(--web-line); border-radius: 16px;
      background: var(--navi-surface-card, #fff); color: var(--navi-text-principal, #1f2937); box-shadow: 0 24px 60px -20px rgb(7 14 24 / 50%);
      font-family: Poppins, sans-serif; text-align: center;
    }
    dialog::backdrop { background: rgb(7 14 24 / 50%); }
    div { display: grid; justify-items: center; gap: 14px; padding: 26px 24px 22px; }
    /* Cerrar sesión no es un error: icono neutro con aro fino; el rojo queda solo en el botón que confirma. */
    ion-icon { padding: 11px; border: 1px solid var(--web-line); border-radius: 50%; background: transparent; color: var(--navi-text-secundario, #6b7280); font-size: 1.5rem; }
    #sign-out-title { margin: 0; padding: 0; font-size: 1.1rem; line-height: 1.4; color: inherit; font-weight: 600; letter-spacing: -.01em; }
    #sign-out-detail { margin: -6px 0 0; color: var(--navi-text-secundario, #6b7280); font-size: .88rem; line-height: 1.45; }
    footer { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; width: 100%; margin-top: 6px; }
    button {
      min-height: 44px; border: 1px solid var(--web-line); border-radius: 10px; background: transparent; color: inherit;
      font: inherit; font-size: .95rem; font-weight: 600; cursor: pointer; transition: background-color 150ms, border-color 150ms;
    }
    button:focus-visible { outline: var(--web-focus, 2px solid #004bc8); outline-offset: 2px; }
    .stay:hover { background: color-mix(in srgb, currentColor 8%, transparent); }
    .leave { border-color: #c22f3d; background: #c22f3d; color: #fff; }
    .leave:hover { border-color: #a32431; background: #a32431; }
    :host-context(html.nav-web-dark) .leave { border-color: #b4444d; background: #b4444d; }
    :host-context(html.nav-web-dark) .leave:hover { border-color: #a94049; background: #a94049; }
    @media (prefers-reduced-motion: no-preference) {
      dialog[open] { animation: sign-out-in 150ms ease-out; }
      dialog[open]::backdrop { animation: sign-out-fade 150ms ease-out; }
    }
    @keyframes sign-out-in { from { opacity: 0; transform: translateY(8px) scale(.98); } }
    @keyframes sign-out-fade { from { opacity: 0; } }
  `,
})
export class SignOutDialogComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly icon = doorOutline;
  readonly confirmed = output<void>();

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
  }
}
