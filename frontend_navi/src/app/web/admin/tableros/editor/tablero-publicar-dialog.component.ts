import { Component, ElementRef, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { WebSessionService } from '../../../acceso/web-session.service';
import { allManagers, loadManagers, type Manager } from '../../../shared/paneles/board-api';
import type { Board } from '../../../shared/paneles/board-layout';
import { TablerosStore } from '../tableros.store';
import { DialogCloseComponent } from '../../../shared/ui/dialog-close.component';

const everyone: Manager = { id: allManagers, email: allManagers, name: 'Todos los gerentes' };

/**
 * Publica un tablero para un gerente activo o para todos. El backend acepta un único destinatario por
 * tablero (`PUT /paneles/:id/publicacion`), por eso la elección es exclusiva.
 */
@Component({
  selector: 'app-tablero-publicar-dialog',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog" aria-labelledby="publish-title" (cancel)="busy() ? $event.preventDefault() : undefined">
      <app-dialog-close />
      <form method="dialog" (submit)="$event.preventDefault(); publish()">
        <h2 id="publish-title">Publicar «{{ board().name }}»</h2>
        <p class="g-muted">Gerencia verá la versión actual en modo lectura. Volver a publicar reemplaza la anterior.</p>
        @if (!board().widgets.length) {
          <p class="field-error" role="alert">Agrega al menos una visualización antes de publicar.</p>
        } @else if (managers() === null) {
          <p class="g-muted" role="status">Cargando gerentes…</p>
        } @else {
          <fieldset class="recipients">
            <legend>Destinatario</legend>
            @for (manager of options(); track manager.id) {
              <label><input type="radio" name="recipient" [checked]="selected() === manager.id" (change)="selected.set(manager.id)">
                <span>{{ manager.name }} @if (manager.id !== everyone.id) { <small>{{ manager.email }}</small> }</span></label>
            }
            @if (options().length === 1) { <p class="g-muted">No hay gerentes activos individuales; puedes publicar para todos.</p> }
          </fieldset>
        }
        <p class="field-error" role="alert">{{ error() }}</p>
        <footer>
          <button type="button" class="g-button g-button-secondary" [disabled]="busy()" (click)="dialog.close()">Cancelar</button>
          <button type="submit" class="g-button" [disabled]="busy() || !canPublish()">{{ busy() ? 'Publicando…' : 'Publicar' }}</button>
        </footer>
      </form>
    </dialog>`,
  styles: `
    .recipients { display: grid; gap: 6px; max-height: 280px; overflow: auto; margin: 0; padding: 0; border: 0; }
    .recipients legend { margin-bottom: 6px; font-size: .82rem; font-weight: 600; }
    .recipients label { display: flex; align-items: center; gap: 10px; padding: 8px 10px; border: 1px solid var(--g-line);
      border-radius: var(--web-control-radius); cursor: pointer; }
    .recipients label:has(:checked) { border-color: var(--web-link); background: var(--navi-blue-soft-bg); }
    .recipients span { display: grid; }
    .recipients small { color: var(--g-muted); }
  `,
})
export class TableroPublicarDialogComponent {
  private readonly store = inject(TablerosStore);
  private readonly sessions = inject(WebSessionService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private request?: AbortController;
  readonly board = input.required<Board>();
  readonly published = output<string>();
  readonly everyone = everyone;
  readonly managers = signal<Manager[] | null>(null);
  readonly selected = signal(everyone.id);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly options = computed(() => [everyone, ...(this.managers() ?? [])]);
  readonly canPublish = computed(() => this.board().widgets.length > 0 && this.managers() !== null && !!this.selected());

  open(): void {
    this.error.set('');
    const current = this.store.publications().get(this.board().id)?.recipient;
    this.selected.set(current ?? everyone.id);
    this.dialog().nativeElement.showModal();
    if (this.managers() === null) void this.loadManagers();
  }

  async publish(): Promise<void> {
    const recipient = this.options().find(item => item.id === this.selected());
    if (!recipient || !this.canPublish() || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.store.publish(this.board(), recipient);
      this.dialog().nativeElement.close();
      this.published.emit(recipient.name);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo publicar el tablero.');
    } finally {
      this.busy.set(false);
    }
  }

  private async loadManagers(): Promise<void> {
    const token = this.sessions.session()?.accessToken;
    if (!token) return;
    this.request?.abort();
    this.request = new AbortController();
    try {
      this.managers.set(await loadManagers(token, this.request.signal));
    } catch {
      // Sin la lista individual sigue siendo posible publicar para todos los gerentes.
      this.managers.set([]);
      this.error.set('No se pudo cargar la lista de gerentes; solo está disponible «Todos los gerentes».');
    }
  }
}
