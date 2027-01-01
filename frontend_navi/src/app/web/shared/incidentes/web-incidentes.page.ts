import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { Records } from '../api/records';
import { ApiError, SessionApi } from '../api/session-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { formatDateTime, formatPercent, plural, sentence, timeAgo } from '../ui/format';
import { PaginasComponent, paginate } from '../ui/paginas.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';
import { IncidenteDetalleComponent } from './incidente-detalle.component';
import {
  estadosIncidente, estadosSello, nombreDe, ordenarIncidentes, tipoIncidente, urlArchivo,
  type EstadoIncidente, type EstadoSello, type Incidente, type Inspeccion, type Turno,
} from './incidente';

type View = 'incidentes' | 'inspecciones' | 'turnos';
const pageSize = 12;
const shiftKindOf = (shift: Turno): string => sentence(shift.tipoTurno || 'estándar');
const unique = (values: readonly string[]): string[] => [...new Set(values)].sort((a, b) => a.localeCompare(b, 'es'));

/** Incidentes, inspecciones del escáner y turnos de operadores. Solo Administración elimina incidentes. */
@Component({
  selector: 'app-web-incidentes',
  imports: [ActionButtonComponent, ConfirmDialogComponent, IncidenteDetalleComponent, IonIcon, PaginasComponent, WebSkeletonComponent, WebToastComponent],
  templateUrl: './web-incidentes.page.html',
  styleUrl: './web-incidentes.page.scss',
})
export class WebIncidentesPage {
  private readonly api = inject(SessionApi);
  private readonly session = inject(WebSessionService).session;
  private readonly lifetime = new AbortController();
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  readonly detail = viewChild.required(IncidenteDetalleComponent);

  readonly icons = { refreshOutline };
  readonly estadosIncidente = estadosIncidente;
  readonly estadosSello = estadosSello;
  readonly tipoIncidente = tipoIncidente;
  readonly nombreDe = nombreDe;
  readonly shiftKindOf = shiftKindOf;
  readonly urlArchivo = urlArchivo;
  readonly sentence = sentence;
  readonly dateTime = formatDateTime;
  readonly when = timeAgo;
  readonly percent = formatPercent;
  readonly stateOptions = Object.entries(estadosIncidente);
  readonly sealOptions = Object.entries(estadosSello);
  readonly views: readonly { value: View; label: string }[] = [
    { value: 'incidentes', label: 'Incidentes' }, { value: 'inspecciones', label: 'Inspecciones' }, { value: 'turnos', label: 'Turnos' },
  ];

  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  readonly incidentes = new Records<Incidente>('incidentes', 'No se pudieron consultar los incidentes.');
  private readonly inspecciones = new Records<Inspeccion>('escaner/historial?limit=50', 'No se pudieron consultar las inspecciones.');
  private readonly turnos = new Records<Turno>('auth/turnos', 'No se pudieron consultar los turnos.');
  readonly view = signal<View>('incidentes');
  readonly current = computed<Records<unknown>>(() => ({ incidentes: this.incidentes, inspecciones: this.inspecciones, turnos: this.turnos })[this.view()]);

  readonly state = signal<'' | EstadoIncidente>('');
  readonly seal = signal<'' | EstadoSello>('');
  readonly visibleIncidents = computed(() => ordenarIncidentes(this.incidentes.items() ?? []).filter(item => !this.state() || item.estado === this.state()));
  readonly visibleScans = computed(() => (this.inspecciones.items() ?? []).filter(item => !this.seal() || item.estadoSello === this.seal()));
  readonly incidentPages = paginate(this.visibleIncidents, pageSize);
  readonly scanPages = paginate(this.visibleScans, pageSize);
  readonly operator = signal('');
  readonly shiftKind = signal('');
  readonly shiftState = signal<'' | Turno['estado']>('');
  readonly operators = computed(() => unique((this.turnos.items() ?? []).map(item => nombreDe(item.operadorId))));
  readonly shiftKinds = computed(() => unique((this.turnos.items() ?? []).map(shiftKindOf)));
  readonly filteringShifts = computed(() => !!(this.operator() || this.shiftKind() || this.shiftState()));
  readonly visibleShifts = computed(() => (this.turnos.items() ?? []).filter(item => (!this.operator() || nombreDe(item.operadorId) === this.operator())
    && (!this.shiftKind() || shiftKindOf(item) === this.shiftKind()) && (!this.shiftState() || item.estado === this.shiftState())));
  readonly shiftPages = paginate(this.visibleShifts, pageSize);
  readonly summary = computed(() => {
    const open = (this.incidentes.items() ?? []).filter(item => item.estado !== 'resuelto').length;
    return open ? plural(open, 'incidente sin resolver', 'incidentes sin resolver') : 'Todos los incidentes están resueltos';
  });

  readonly busy = signal(false);
  readonly error = signal('');
  readonly notice = new TimedNotice();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.incidentes.load();
  }

  clearShiftFilters(): void {
    this.operator.set('');
    this.shiftKind.set('');
    this.shiftState.set('');
  }

  show(view: View): void {
    this.view.set(view);
    this.error.set('');
    if (!this.current().items()) void this.current().load();
  }

  onUpdated(): void {
    this.notice.show('Estado del incidente actualizado.');
    void this.incidentes.load();
  }

  async remove(incidente: Incidente): Promise<void> {
    const accepted = await this.confirm().ask({
      title: '¿Eliminar el incidente?', message: `${tipoIncidente(incidente)} del viaje ${nombreDe(incidente.viajeId)}. No se puede deshacer.`,
      effects: ['Las alertas relacionadas también se actualizan.'], accept: 'Eliminar incidente', stay: 'Conservar incidente', tone: 'danger',
    });
    if (!accepted || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.call(`incidentes/${encodeURIComponent(incidente._id)}`, { method: 'DELETE', signal: this.lifetime.signal });
      this.notice.show('Incidente eliminado.');
      await this.incidentes.load();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos eliminar el incidente.');
    } finally {
      this.busy.set(false);
    }
  }
}
