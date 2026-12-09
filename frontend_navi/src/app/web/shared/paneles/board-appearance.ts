import { Component, Injectable, inject, signal } from '@angular/core';

const squareKey = 'naviport.board-square-corners';

/**
 * Apariencia de los lienzos en este navegador: tarjetas redondeadas (por defecto) o con bordes rectos.
 * Es una preferencia de quien mira, no del tablero: el contrato del panel no guarda estilo de borde.
 */
@Injectable({ providedIn: 'root' })
export class BoardAppearance {
  readonly square = signal(read());

  toggleSquare(): void {
    const next = !this.square();
    this.square.set(next);
    try { localStorage.setItem(squareKey, next ? '1' : '0'); } catch { /* Solo en memoria. */ }
  }
}

function read(): boolean {
  try { return localStorage.getItem(squareKey) === '1'; } catch { return false; }
}

/** Botón compacto para alternar bordes rectos o redondeados en todos los lienzos. */
@Component({
  selector: 'app-board-corners-button',
  template: `
    <button type="button" class="g-button g-button-secondary corners" [attr.aria-pressed]="appearance.square()"
      [title]="appearance.square() ? 'Usar bordes redondeados' : 'Usar bordes rectos'" (click)="appearance.toggleSquare()">
      <span class="corners-icon" [class.is-square]="appearance.square()" aria-hidden="true"></span>
      {{ appearance.square() ? 'Bordes rectos' : 'Bordes redondeados' }}
    </button>`,
  styles: `
    :host { display: contents; }
    .corners { gap: 8px; white-space: nowrap; }
    .corners-icon { width: 14px; height: 14px; border: 2px solid currentColor; border-radius: 5px; }
    .corners-icon.is-square { border-radius: 0; }
  `,
})
export class BoardCornersButtonComponent {
  readonly appearance = inject(BoardAppearance);
}
