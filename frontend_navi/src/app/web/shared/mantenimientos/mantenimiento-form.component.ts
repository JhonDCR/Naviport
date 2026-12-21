import { Component, DestroyRef, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { DialogCloseComponent } from '../ui/dialog-close.component';
import { fromDateTimeInput, toDateTimeInput } from '../ui/format';
import { buque, type EstadoMantenimiento, type Mantenimiento, type TipoMantenimiento } from './mantenimiento';

export interface Buque {
  id: string;
  label: string;
}

interface Values {
  buqueId: string;
  tipo: TipoMantenimiento;
  descripcion: string;
  costoUSD: string;
  responsable: string;
  fechaProgramada: string;
  estado: EstadoMantenimiento;
  fechaReal: string;
}

const empty: Values = { buqueId: '', tipo: 'preventivo', descripcion: '', costoUSD: '', responsable: '', fechaProgramada: '', estado: 'pendiente', fechaReal: '' };

/** Ventana para programar (Administración) o editar un mantenimiento. */
@Component({
  selector: 'app-mantenimiento-form',
  imports: [DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog web-dialog-wide" aria-labelledby="maintenance-title" (cancel)="busy() ? $event.preventDefault() : undefined">
      <app-dialog-close />
      <form novalidate (submit)="$event.preventDefault(); submit()">
        <h2 id="maintenance-title">{{ editing() ? 'Editar mantenimiento' : 'Programar mantenimiento' }}</h2>
        @let form = values();
        <fieldset class="g-form" [disabled]="busy()">
          @if (editing(); as item) {
            <p class="is-wide g-muted">{{ buque(item).nombre }}</p>
          } @else {
            <label class="g-control is-double">
              Buque
              <select required (change)="set('buqueId', $any($event.target).value)">
                <option value="" [selected]="!form.buqueId">Elegir buque</option>
                @for (ship of buques(); track ship.id) { <option [value]="ship.id" [selected]="form.buqueId === ship.id">{{ ship.label }}</option> }
              </select>
            </label>
          }
          <label class="g-control">
            Tipo
            <select (change)="set('tipo', $any($event.target).value)">
              <option value="preventivo" [selected]="form.tipo === 'preventivo'">Preventivo</option>
              <option value="correctivo" [selected]="form.tipo === 'correctivo'">Correctivo</option>
            </select>
          </label>
          <label class="g-control">Costo estimado (USD)<input type="number" min="0" step="0.01" [value]="form.costoUSD" (input)="set('costoUSD', $any($event.target).value)"></label>
          <label class="g-control">Responsable<input type="text" [value]="form.responsable" (input)="set('responsable', $any($event.target).value)" placeholder="Astillero o equipo"></label>
          <label class="g-control">Fecha programada<input type="datetime-local" required [value]="form.fechaProgramada" (input)="set('fechaProgramada', $any($event.target).value)"></label>
          @if (editing()) {
            <label class="g-control">
              Estado
              <select (change)="set('estado', $any($event.target).value)">
                <option value="pendiente" [selected]="form.estado === 'pendiente'">Pendiente</option>
                <option value="completado" [selected]="form.estado === 'completado'">Completado</option>
              </select>
            </label>
            <label class="g-control">Fecha en que se realizó<input type="datetime-local" [value]="form.fechaReal" (input)="set('fechaReal', $any($event.target).value)"></label>
          }
          <label class="g-control is-wide">Trabajo a realizar<textarea rows="3" [value]="form.descripcion" (input)="set('descripcion', $any($event.target).value)"></textarea></label>
        </fieldset>
        <p class="field-error" role="alert">{{ error() }}</p>
        <footer>
          <button type="button" class="g-button g-button-secondary" [disabled]="busy()" (click)="dialog.close()">Descartar</button>
          <button type="submit" class="g-button" [disabled]="busy()">{{ busy() ? 'Guardando…' : editing() ? 'Guardar cambios' : 'Programar mantenimiento' }}</button>
        </footer>
      </form>
    </dialog>
  `,
  styles: 'fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }',
})
export class MantenimientoFormComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  private readonly dialogRef = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly buques = input.required<readonly Buque[]>();
  /** Emite el aviso que debe mostrar la página. */
  readonly saved = output<string>();

  readonly buque = buque;
  readonly editing = signal<Mantenimiento | null>(null);
  readonly values = signal<Values>(empty);
  readonly busy = signal(false);
  readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(item: Mantenimiento | null): void {
    this.editing.set(item);
    this.error.set('');
    this.values.set(item ? {
      buqueId: buque(item).id,
      tipo: item.tipo,
      descripcion: item.descripcion ?? '',
      costoUSD: String(item.costoUSD ?? ''),
      responsable: item.responsable ?? '',
      fechaProgramada: toDateTimeInput(item.fechas?.programada),
      estado: item.estado,
      fechaReal: toDateTimeInput(item.fechas?.real),
    } : empty);
    this.dialogRef().nativeElement.showModal();
  }

  set<K extends keyof Values>(key: K, value: Values[K]): void {
    this.values.update(values => ({ ...values, [key]: value }));
    this.error.set('');
  }

  async submit(): Promise<void> {
    if (this.busy()) return;
    const values = this.values();
    const editing = this.editing();
    const fechaProgramada = fromDateTimeInput(values.fechaProgramada);
    const fechaReal = editing && fromDateTimeInput(values.fechaReal);
    const cost = values.costoUSD.trim() ? Number(values.costoUSD) : null;
    const error = !editing && !values.buqueId ? 'Elige el buque.'
      : !fechaProgramada ? 'Indica la fecha programada.'
      : cost !== null && !(cost >= 0) ? 'El costo debe ser un número mayor o igual a cero.' : '';
    this.error.set(error);
    if (error) return;

    const [descripcion, responsable] = [values.descripcion.trim(), values.responsable.trim()];
    const body = {
      tipo: values.tipo,
      fechaProgramada,
      ...(editing ? { estado: values.estado } : { buqueId: values.buqueId }),
      ...(fechaReal && { fechaReal }),
      ...(descripcion && { descripcion }),
      ...(responsable && { responsable }),
      ...(cost !== null && { costoUSD: cost }),
    };
    this.busy.set(true);
    try {
      await this.api.call(editing ? `mantenimientos/${encodeURIComponent(editing._id)}` : 'mantenimientos', { method: editing ? 'PATCH' : 'POST', body, signal: this.lifetime.signal });
      this.dialogRef().nativeElement.close();
      this.saved.emit(editing ? 'Mantenimiento actualizado.' : 'Mantenimiento programado.');
    } catch (failure) {
      if (!this.lifetime.signal.aborted) this.error.set(failure instanceof ApiError ? failure.message : 'No se pudo guardar el mantenimiento.');
    } finally {
      this.busy.set(false);
    }
  }
}
