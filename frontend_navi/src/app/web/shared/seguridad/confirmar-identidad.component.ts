import { Component, ElementRef, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { isRecord, webRequest } from '../api/web-api';
import { DialogCloseComponent } from '../ui/dialog-close.component';
import { ConfirmarIdentidad, type Peticion } from './confirmar-identidad.service';

/** Ventana que avisa qué se va a cambiar y, si la opción está activa, pide la contraseña de Administración. */
@Component({
  selector: 'app-confirmar-identidad',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog" aria-labelledby="identidad-titulo" aria-describedby="identidad-aviso" (cancel)="enviando() ? $event.preventDefault() : undefined" (close)="cerrado()">
      <app-dialog-close />
      @if (identidad.peticion(); as peticion) {
        <form #form novalidate (submit)="$event.preventDefault(); confirmar(peticion)">
          <h2 id="identidad-titulo">{{ peticion.titulo }}</h2>
          <p id="identidad-aviso">{{ peticion.aviso }}</p>
          @if (peticion.clave) {
          <input class="cuenta" type="text" name="username" autocomplete="username" readonly tabindex="-1" aria-hidden="true" [value]="session()?.usuario?.correo ?? ''">
          <label class="g-control">Tu contraseña
            <input type="password" name="password" autocomplete="current-password" autofocus required [disabled]="enviando()" [attr.aria-invalid]="!!error()" (input)="error.set('')">
          </label>
          }
          @if (error()) { <p class="field-error" role="alert">{{ error() }}</p> }
          <footer>
            <button type="button" class="g-button g-button-secondary" [disabled]="enviando()" (click)="dialog.close()">No cambiar nada</button>
            <button type="submit" class="g-button" [disabled]="enviando()">{{ enviando() ? 'Comprobando…' : peticion.activar === undefined ? (peticion.clave ? 'Confirmar y seguir' : 'Sí, continuar') : peticion.activar ? 'Activar' : 'Desactivar' }}</button>
          </footer>
        </form>
      }
    </dialog>
  `,
  styles: `
    :host input[type='password']:is(:focus, :focus-visible) { outline: none; }
    .cuenta { position: absolute; width: 1px; height: 1px; min-height: 0; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); }
  `,
})
export class ConfirmarIdentidadComponent {
  readonly identidad = inject(ConfirmarIdentidad);
  readonly session = inject(WebSessionService).session;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly enviando = signal(false);
  readonly error = signal('');
  private confirmado = false;

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (!this.identidad.peticion() || dialog.open) return;
      this.confirmado = false;
      this.error.set('');
      dialog.showModal();
    });
  }

  async confirmar({ clave, activar }: Peticion): Promise<void> {
    if (this.enviando()) return;
    if (!clave) {
      this.confirmado = true;
      this.dialog().nativeElement.close();
      return;
    }
    const password = this.dialog().nativeElement.querySelector<HTMLInputElement>('[type=password]')?.value ?? '';
    if (!password) { this.error.set('Escribe tu contraseña.'); return; }
    this.enviando.set(true);
    this.error.set('');
    try {
      const token = this.session()?.accessToken;
      const response = await (activar === undefined
        ? webRequest('auth/confirmar-password', { token, method: 'POST', body: { password } })
        : webRequest('auth/confirmacion-cambios', { token, method: 'PATCH', body: { activa: activar, password } }));
      if (!response.ok) {
        const data: unknown = await response.json().catch(() => null);
        throw new Error(isRecord(data) && typeof data['message'] === 'string' ? data['message'] : 'No pudimos comprobarla. Inténtalo de nuevo.');
      }
      this.confirmado = true;
      this.dialog().nativeElement.close();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No pudimos comprobarla. Inténtalo de nuevo.');
    } finally {
      this.enviando.set(false);
    }
  }

  cerrado(): void {
    this.identidad.responder(this.confirmado);
  }
}
