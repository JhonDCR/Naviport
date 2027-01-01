import { Component, inject } from '@angular/core';
import { ConfirmarIdentidad } from './confirmar-identidad.service';

/** Interruptor del perfil de Administración: pedir la contraseña antes de editar. */
@Component({
  selector: 'app-opcion-confirmar',
  template: `
    <div>
      <strong id="opcion-confirmar">Pedir mi contraseña antes de editar</strong>
      <p>En viajes en ruta, cargas en camino, cuentas de usuario y todo lo que ya está en marcha. También después de 15 minutos sin confirmarla.</p>
    </div>
    <button type="button" role="switch" aria-labelledby="opcion-confirmar" [attr.aria-checked]="identidad.activa() === true" [disabled]="identidad.activa() === null" (click)="identidad.cambiarOpcion(!identidad.activa())"><i></i></button>
    <span aria-hidden="true">{{ identidad.activa() === null ? '' : identidad.activa() ? 'Activada' : 'Desactivada' }}</span>
  `,
  styles: `
    :host { display: grid; grid-template-columns: minmax(0, 1fr) auto 92px; align-items: center; gap: 4px 14px; }
    strong { font-size: .93rem; font-weight: 600; }
    p { max-width: 60ch; margin: 3px 0 0; color: var(--g-muted); font-size: .86rem; line-height: 1.5; }
    span { color: var(--g-muted); font-size: .84rem; }
    button { position: relative; width: 50px; height: 28px; padding: 0; border: 0; border-radius: 14px; background: color-mix(in srgb, var(--g-muted) 42%, var(--g-white)); cursor: pointer; transition: background-color 160ms; }
    button[aria-checked='true'] { background: #0b5cd6; }
    button:focus-visible { outline: var(--web-focus); outline-offset: 2px; }
    button:disabled { opacity: .5; cursor: default; }
    i { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; transition: translate 160ms; }
    [aria-checked='true'] i { translate: 22px; }
    @media (max-width: 560px) { :host { grid-template-columns: minmax(0, 1fr) auto; } span { display: none; } }
    @media (prefers-reduced-motion: reduce) { button, i { transition: none; } }
  `,
})
export class OpcionConfirmarComponent {
  readonly identidad = inject(ConfirmarIdentidad);

  constructor() {
    void this.identidad.consultar();
  }
}
