import { Component, DestroyRef, inject, output, signal, viewChild } from '@angular/core';
import { WebSessionService } from '../../acceso/web-session.service';
import { ApiError, SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { incidentePdf } from '../documentos/incidente-pdf';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { downloadFile } from '../ui/download-file';
import { daysFromToday, formatDateTime, sentence } from '../ui/format';
import { PanelDetalleComponent } from '../ui/panel-detalle.component';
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
  imports: [ConfirmDialogComponent, PanelDetalleComponent],
  template: `
    @let item = incidente();
    <app-panel-detalle tipo="Incidente" [titulo]="item ? tipoIncidente(item) : ''" [estado]="item ? estados[item.estado] : null"
      [contexto]="item ? 'Viaje ' + nombreDe(item.viajeId) + ' · ' + nombreDe(item.buqueId) : ''" [busy]="!!pending()" (closed)="incidente.set(null)">
      @if (error()) { <p class="g-alert" role="alert">{{ error() }}</p> }
      @if (item) {
        <section class="panel-seccion">
          <h3>Qué pasó</h3>
          <p>{{ item.descripcion }}</p>
          <dl class="g-facts">
            <div><dt>Gravedad</dt><dd>{{ sentence(item.gravedad) }}</dd></div>
            <div><dt>Contenedor</dt><dd>{{ item.codigoContenedor || '—' }}</dd></div>
          </dl>
        </section>
        <section class="panel-seccion">
          <h3>Seguimiento</h3>
          <ol class="pasos">
            <li class="hecho"><strong>Reportado</strong><span>{{ nombreDe(item.operadorId) }} · {{ dateTime(item.fecha) }}</span></li>
            @if (item.estado === 'en_revision') { <li class="revision"><strong>En revisión</strong><span>Alguien del equipo lo está atendiendo</span></li> }
            @if (item.estado === 'resuelto') {
              <li class="hecho"><strong>Resuelto</strong><span>{{ item.fechaResolucion ? dateTime(item.fechaResolucion) : 'Sin fecha registrada' }}</span></li>
            } @else { <li><strong>Falta resolverlo</strong><span>{{ abiertoDesde(item.fecha) }}</span></li> }
          </ol>
        </section>
        @if (urlArchivo(item.evidenciaImagen?.rutaArchivo); as photo) {
          <section class="panel-seccion">
            <h3>Evidencia</h3>
            @if (!photoFailed()) { <img class="panel-foto" [src]="photo" alt="Foto del incidente" (error)="photoFailed.set(true)"> }
            <p><a class="g-link" [href]="photo" target="_blank" rel="noopener noreferrer">Abrir foto en otra pestaña</a></p>
          </section>
        }
      }
      <ng-container panelAcciones>
        @if (item) {
          <button type="button" class="g-button g-button-secondary" [disabled]="exporting()" (click)="download(item)">{{ exporting() ? 'Preparando…' : 'Descargar PDF' }}</button>
          @for (action of acciones[item.estado]; track action.estado) {
            <button type="button" class="g-button" [class.g-button-secondary]="!action.primary" [disabled]="!!pending()" (click)="change(item, action)">{{ pending() === action.estado ? 'Guardando…' : action.label }}</button>
          }
        }
      </ng-container>
    </app-panel-detalle>
    <app-confirm-dialog />
  `,
  styles: `
    .pasos { display: grid; margin: 0; padding: 4px 0 0; list-style: none; }
    .pasos li { position: relative; display: grid; gap: 1px; padding: 0 0 18px 26px; font-size: .9rem; }
    .pasos li:last-child { padding-bottom: 0; }
    .pasos li::before { content: ''; position: absolute; top: 5px; left: 0; box-sizing: border-box; width: 11px; height: 11px; border: 2px solid var(--g-muted); border-radius: 50%; }
    .pasos .hecho::before { border-color: var(--web-status-success); background: var(--web-status-success); }
    .pasos .revision::before { border-color: var(--web-status-pending); background: var(--web-status-pending); }
    .pasos li:not(:last-child)::after { content: ''; position: absolute; inset: 18px auto 2px 4.5px; width: 2px; background: var(--g-line); }
    .pasos strong { font-weight: 600; }
    .pasos span { color: var(--g-muted); font-size: .84rem; }
  `,
})
export class IncidenteDetalleComponent {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  private readonly session = inject(WebSessionService);
  private readonly panel = viewChild.required(PanelDetalleComponent);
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
  readonly exporting = signal(false);
  readonly photoFailed = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
  }

  abiertoDesde(fecha: string): string {
    const dias = -daysFromToday(Date.parse(fecha));
    return dias > 0 ? `Lleva ${dias} ${dias === 1 ? 'día' : 'días'} abierto` : 'Se reportó hoy';
  }

  open(incidente: Incidente): void {
    this.incidente.set(incidente);
    this.error.set('');
    this.photoFailed.set(false);
    this.panel().open();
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
      this.panel().close();
      this.updated.emit();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos cambiar el estado.');
    } finally {
      this.pending.set('');
    }
  }

  async download(incidente: Incidente): Promise<void> {
    if (this.exporting()) return;
    this.exporting.set(true);
    this.error.set('');
    try {
      const file = await incidentePdf(incidente, this.session.session()?.usuario.nombre);
      if (!this.lifetime.signal.aborted) downloadFile(file);
    } catch {
      this.error.set('No pudimos generar el PDF. Inténtalo de nuevo.');
    } finally {
      this.exporting.set(false);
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
