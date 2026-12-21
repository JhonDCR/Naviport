import { Component, DestroyRef, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { DialogCloseComponent } from '../ui/dialog-close.component';
import { formatDateTime, sentence } from '../ui/format';
import { consecuencias, estadosIncidente, nombreDe, tipoIncidente, urlArchivo, type EstadoIncidente, type Incidente } from './incidente';

interface Accion {
  estado: EstadoIncidente;
  label: string;
  primary?: boolean;
}

const acciones: Record<EstadoIncidente, readonly Accion[]> = {
  abierto: [{ estado: 'en_revision', label: 'Pasar a revisión' }, { estado: 'resuelto', label: 'Marcar resuelto', primary: true }],
  en_revision: [{ estado: 'abierto', label: 'Volver a abierto' }, { estado: 'resuelto', label: 'Marcar resuelto', primary: true }],
  resuelto: [{ estado: 'en_revision', label: 'Reabrir en revisión' }, { estado: 'abierto', label: 'Reabrir' }],
};

/** Panel lateral de un incidente, con sus cambios de estado. */
@Component({
  selector: 'app-incidente-detalle',
  imports: [ConfirmDialogComponent, DialogCloseComponent],
  template: `
    <dialog #dialog class="web-dialog web-drawer" aria-labelledby="incident-title" (cancel)="pending() ? $event.preventDefault() : undefined" (close)="incidente.set(null)">
      <app-dialog-close outside />
      @if (incidente(); as item) {
        @let status = estados[item.estado];
        <header>
          <h2 id="incident-title">{{ tipoIncidente(item) }}</h2>
          <p>{{ nombreDe(item.viajeId) }} · {{ nombreDe(item.buqueId) }}</p>
        </header>
        @if (error()) { <p class="g-alert" role="alert">{{ error() }}</p> }
        <dl class="g-facts">
          <div><dt>Estado</dt><dd><span class="g-status" [attr.data-tone]="status.tone">{{ status.label }}</span></dd></div>
          <div><dt>Gravedad</dt><dd>{{ sentence(item.gravedad) }}</dd></div>
          <div class="is-wide"><dt>Descripción</dt><dd>{{ item.descripcion }}</dd></div>
          <div><dt>Reportado</dt><dd>{{ dateTime(item.fecha) }}</dd></div>
          <div><dt>Resuelto</dt><dd>{{ dateTime(item.fechaResolucion) }}</dd></div>
          <div><dt>Operador</dt><dd>{{ nombreDe(item.operadorId) }}</dd></div>
          <div><dt>Contenedor</dt><dd>{{ item.codigoContenedor || '—' }}</dd></div>
          @if (urlArchivo(item.evidenciaImagen?.rutaArchivo); as photo) {
            <div class="is-wide"><dt>Evidencia</dt><dd><a class="g-link" [href]="photo" target="_blank" rel="noopener noreferrer">Ver foto</a></dd></div>
          }
        </dl>
        <footer>
          @for (action of acciones[item.estado]; track action.estado) {
            <button type="button" class="g-button" [class.g-button-secondary]="!action.primary" [disabled]="!!pending()" (click)="change(item, action)">{{ pending() === action.estado ? 'Guardando…' : action.label }}</button>
          }
        </footer>
      }
    </dialog>
    <app-confirm-dialog />
  `,
})
export class IncidenteDetalleComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  readonly updated = output<void>();

  readonly estados = estadosIncidente;
  readonly acciones = acciones;
  readonly tipoIncidente = tipoIncidente;
  readonly nombreDe = nombreDe;
  readonly urlArchivo = urlArchivo;
  readonly sentence = sentence;
  readonly dateTime = formatDateTime;

  readonly incidente = signal<Incidente | null>(null);
  readonly pending = signal<EstadoIncidente | ''>('');
  readonly error = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  open(incidente: Incidente): void {
    this.incidente.set(incidente);
    this.error.set('');
    this.dialog().nativeElement.showModal();
    void this.refresh(incidente._id);
  }

  async change(incidente: Incidente, action: Accion): Promise<void> {
    const effects = consecuencias(incidente, action.estado);
    const accepted = !effects.length && incidente.gravedad !== 'alta' || await this.confirm().ask({
      title: `¿${action.label}?`,
      message: `${tipoIncidente(incidente)} de gravedad ${incidente.gravedad} en el viaje ${nombreDe(incidente.viajeId)}.${effects.length ? ' Además:' : ''}`,
      effects, accept: action.label, stay: 'Dejar como está',
    });
    if (!accepted || this.pending()) return;
    this.pending.set(action.estado);
    this.error.set('');
    try {
      await this.api.call(`incidentes/${encodeURIComponent(incidente._id)}/estado`, { method: 'PATCH', body: { estado: action.estado }, signal: this.lifetime.signal });
      this.dialog().nativeElement.close();
      this.updated.emit();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No se pudo cambiar el estado.');
    } finally {
      this.pending.set('');
    }
  }

  /** La lista ya trae lo necesario: si el detalle no llega, se conserva lo que hay. */
  private async refresh(id: string): Promise<void> {
    try {
      const data = await this.api.call(`incidentes/${encodeURIComponent(id)}`, { signal: this.lifetime.signal });
      if (isRecord(data) && data['_id'] === id && this.incidente()?._id === id) this.incidente.set(data as unknown as Incidente);
    } catch {
      // Sin detalle actualizado.
    }
  }
}
