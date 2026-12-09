import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

type TableroEstado = 'loading' | 'error' | 'missing';

/** Estados de página compartidos por la vista y el editor: cargando, error de carga y tablero inexistente. */
@Component({
  selector: 'app-tablero-estado',
  imports: [RouterLink],
  template: `
    @switch (estado()) {
      @case ('loading') { <section class="page-state" role="status"><p>Cargando tablero…</p></section> }
      @case ('error') {
        <section class="page-state" role="alert">
          <h1>No se pudo abrir el tablero</h1>
          <p>{{ message() }}</p>
          <button type="button" class="g-button" (click)="retry.emit()">Reintentar</button>
        </section>
      }
      @case ('missing') {
        <section class="page-state" role="alert">
          <h1>Este tablero no existe</h1>
          <p>Puede que se haya eliminado o que pertenezca a otra cuenta.</p>
          <a class="g-button" routerLink="/admin/tableros">Volver a Tableros</a>
        </section>
      }
    }
  `,
  styles: `
    .page-state { display: grid; justify-items: start; gap: 10px; max-width: 40rem; padding-block: 40px; }
    .page-state h1 { margin: 0; font-size: 1.4rem; }
    .page-state p { margin: 0; color: var(--g-muted); }
    .page-state .g-button { text-decoration: none; }
  `,})
export class TableroEstadoComponent {
  readonly estado = input.required<TableroEstado>();
  readonly message = input('');
  readonly retry = output<void>();
}
