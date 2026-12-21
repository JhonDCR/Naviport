import { Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import { AYUDA, MANUAL, type ClaveAyuda, type PublicoManual } from '../../../core/contenido/ayuda';
import { DialogCloseComponent } from './dialog-close.component';

/**
 * Botón «?» de la web: abre un diálogo sobrio con qué hace la pantalla y sus pasos clave, y desde ahí
 * el manual de uso del rol. Mismos textos que la app móvil (`core/contenido/ayuda.ts`).
 */
@Component({
  selector: 'app-web-ayuda',
  imports: [DialogCloseComponent],
  template: `
    <button type="button" class="g-icon-button ayuda-boton" [attr.aria-label]="'Ayuda: ' + contenido().titulo"
      title="Ayuda" aria-haspopup="dialog" (click)="abrir()">?</button>

    <dialog #dialogo class="web-dialog" aria-labelledby="web-ayuda-titulo" (close)="viendoManual.set(false)">
      <app-dialog-close outside />
      @if (!viendoManual()) {
        <h2 id="web-ayuda-titulo">{{ contenido().titulo }}</h2>
        <p>{{ contenido().resumen }}</p>
        <ol class="pasos">
          @for (paso of contenido().pasos; track $index) { <li>{{ paso }}</li> }
        </ol>
        <footer>
          <button type="button" class="g-button g-button-secondary" (click)="viendoManual.set(true)">Manual de uso</button>
          <button type="button" class="g-button" autofocus (click)="cerrar()">Entendido</button>
        </footer>
      } @else {
        <h2 id="web-ayuda-titulo">{{ manual().titulo }}</h2>
        <p>{{ manual().entrada }}</p>
        @for (seccion of manual().secciones; track seccion.id) {
          <h3>{{ seccion.titulo }}</h3>
          <ul>@for (punto of seccion.puntos ?? []; track $index) { <li>{{ punto }}</li> }</ul>
        }
        <footer>
          <button type="button" class="g-button g-button-secondary" (click)="viendoManual.set(false)">Volver</button>
          <button type="button" class="g-button" (click)="cerrar()">Entendido</button>
        </footer>
      }
    </dialog>
  `,
  styles: `
    :host { display: inline-flex; }
    .ayuda-boton { font-weight: 700; font-size: 1rem; }
    h2 { margin: 0 0 8px; }
    h3 { margin: 18px 0 6px; font-size: .95rem; }
    p { margin: 0; color: var(--g-muted); line-height: 1.5; }
    ol, ul { display: grid; gap: 8px; margin: 14px 0 0; padding-left: 22px; line-height: 1.5; }
    ul { gap: 4px; margin-top: 0; color: var(--g-muted); }
    li::marker { color: var(--web-link); font-weight: 700; }
    footer { margin-top: 20px; }
  `,
})
export class WebAyudaComponent {
  readonly tema = input.required<ClaveAyuda>();
  readonly publico = input<PublicoManual>('gestion');

  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly viendoManual = signal(false);
  protected readonly contenido = computed(() => AYUDA[this.tema()]);
  protected readonly manual = computed(() => MANUAL[this.publico()]);

  abrir(): void {
    const dialogo = this.dialogo().nativeElement;
    if (!dialogo.open) dialogo.showModal();
  }

  cerrar(): void {
    this.dialogo().nativeElement.close();
  }
}
