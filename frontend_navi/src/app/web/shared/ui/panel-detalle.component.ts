import { Component, ElementRef, ViewEncapsulation, input, output, viewChild } from '@angular/core';
import { DialogCloseComponent } from './dialog-close.component';

export interface EstadoPanel {
  label: string;
  tone: string;
}

let siguienteId = 0;

/**
 * Panel lateral de detalle, el mismo en Cliente, Administración y Gerencia. Siempre en este orden:
 * cabecera fija (qué es, identificador, estado y una línea de contexto), cuerpo que se desplaza y pie fijo con
 * las acciones. Contenido:
 * - `[panelTabs]`: pestañas, bajo la cabecera;
 * - sin atributo: el cuerpo, en bloques `section.panel-seccion` con un `h3` y, si son datos, `dl.g-facts`;
 * - `[panelAcciones]`: botones del pie, la acción principal al final. Sin acciones, el pie no se dibuja.
 * Los estilos están en `web-overlays.scss`; el mapa los usa también en su ficha, que no es una ventana.
 */
@Component({
  selector: 'app-panel-detalle',
  imports: [DialogCloseComponent],
  encapsulation: ViewEncapsulation.None,
  template: `
    <dialog #dialog class="web-dialog web-drawer panel-detalle" [class.is-ancho]="ancho()" [attr.aria-labelledby]="id"
      (cancel)="busy() ? $event.preventDefault() : undefined" (close)="closed.emit()">
      <app-dialog-close outside />
      <header class="panel-cabecera">
        <p class="panel-tipo">{{ tipo() }}</p>
        <div class="panel-titulo">
          <h2 [id]="id">{{ titulo() }}</h2>
          @if (estado(); as state) { <span class="g-status" [attr.data-tone]="state.tone">{{ state.label }}</span> }
        </div>
        @if (contexto()) { <p class="panel-contexto">{{ contexto() }}</p> }
        <ng-content select="[panelTabs]" />
      </header>
      <div class="panel-cuerpo"><ng-content /></div>
      <footer class="panel-pie"><ng-content select="[panelAcciones]" /></footer>
    </dialog>
  `,
})
export class PanelDetalleComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly id = `panel-${++siguienteId}`;
  /** Qué se está viendo: «Carga», «Incidente», «Cotización»… */
  readonly tipo = input.required<string>();
  readonly titulo = input.required<string>();
  readonly estado = input<EstadoPanel | null>(null);
  /** Línea bajo el título: ruta, viaje o cantidad. */
  readonly contexto = input('');
  /** Más ancho, para una tabla de varias columnas. */
  readonly ancho = input(false);
  /** Con una operación en curso no se cierra. */
  readonly busy = input(false);
  readonly closed = output<void>();

  open(): void {
    const dialog = this.dialog().nativeElement;
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.panel-cuerpo')?.scrollTo(0, 0);
  }

  close(): void {
    const dialog = this.dialog().nativeElement;
    if (dialog.open) dialog.close();
  }
}
