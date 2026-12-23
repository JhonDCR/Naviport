import { Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { closeOutline } from 'ionicons/icons';

/** Selección activa de una visualización, junto a ella: qué se eligió, ver su detalle y quitarla. */
@Component({
  selector: 'app-filtro-activo',
  imports: [IonIcon],
  template: `
    @if (detalle()) { <button type="button" class="detalle" (click)="abrir.emit()">{{ detalle() }}</button> }
    <button type="button" class="quitar" [attr.aria-label]="'Quitar filtro: ' + label()" title="Quitar filtro (doble clic o Esc)" (click)="quitar.emit()">
      <span>{{ label() }}</span><ion-icon [icon]="icon" aria-hidden="true" />
    </button>
  `,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; }
    button { display: inline-flex; align-items: center; min-height: 26px; padding: 2px 9px; border: 1px solid transparent; border-radius: 6px;
      font: inherit; font-size: 12px; font-weight: 600; line-height: 1.3; white-space: nowrap; cursor: pointer; }
    .detalle { background: var(--g-white); color: var(--web-link); }
    .detalle:hover { text-decoration: underline; }
    .quitar { gap: 5px; min-width: 0; padding-inline-end: 6px; border-color: color-mix(in srgb, var(--web-link) 35%, var(--g-line)); background: color-mix(in srgb, var(--web-link) 10%, var(--g-white)); color: var(--g-ink); }
    .quitar:hover { border-color: var(--web-link); }
    .quitar span { overflow: hidden; max-width: 15ch; text-overflow: ellipsis; }
    .quitar ion-icon { flex: none; font-size: 15px; }
    @media (prefers-reduced-motion: no-preference) {
      :host { transition: opacity 180ms ease-out; }
      @starting-style { :host { opacity: 0; } }
    }
    button:focus-visible { outline: var(--web-focus); outline-offset: 1px; }
  `,
})
export class FiltroActivoComponent {
  readonly label = input.required<string>();
  /** Texto del botón de detalle («Ver viajes»); vacío, no se muestra. */
  readonly detalle = input('');
  readonly icon = closeOutline;
  readonly abrir = output<void>();
  readonly quitar = output<void>();
}
