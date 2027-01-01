import { Component, afterRenderEffect, computed, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { alertCircleOutline, checkmarkCircleOutline, chevronForward, constructOutline, cubeOutline, refreshOutline, timeOutline, warningOutline } from 'ionicons/icons';
import { ApiError } from '../../shared/api/session-api';
import { ConfirmDialogComponent } from '../../shared/ui/confirm-dialog.component';
import { formatDateTime, plural, timeAgo, daysFromToday } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../../shared/ui/web-toast.component';
import { ViajeMapaComponent } from '../../shared/viajes/viaje-mapa.component';
import { isRecord } from '../../shared/api/web-api';
import { alertStates, type Alert, type AlertKind, type AlertState } from './alerta';
import { AlertasStore } from './alertas.store';
import { TrabajoVencidoComponent } from './trabajo-vencido.component';

type Filter = 'pendientes' | 'resueltas' | 'todas';

const kindIcons: Record<AlertKind, string> = { retraso: timeOutline, averia: cubeOutline, mantenimiento: constructOutline, incidente: warningOutline, otra: alertCircleOutline };
const stateOrder: readonly AlertState[] = ['nueva', 'en_atencion', 'resuelta'];

/** `/gerente/alertas`: la lista por estado y, en el panel lateral, la ruta, el seguimiento y las acciones de cada una. */
@Component({
  selector: 'app-gerente-alertas',
  templateUrl: './gerente-alertas.page.html',
  styleUrl: './gerente-alertas.page.scss',
  imports: [ConfirmDialogComponent, IonIcon, PanelDetalleComponent, RouterLink, TrabajoVencidoComponent, ViajeMapaComponent, WebSkeletonComponent, WebToastComponent],
})
export class GerenteAlertasPage {
  readonly store = inject(AlertasStore);
  private readonly router = inject(Router);
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  /** `?alerta=`: la que se abre al llegar desde Inicio o el aviso emergente. */
  readonly alerta = input<string>();
  readonly states = alertStates;
  readonly icons = { checkmarkCircleOutline, chevronForward, refreshOutline };
  readonly kindIcons = kindIcons;
  readonly when = timeAgo;
  readonly dateTime = formatDateTime;
  readonly filter = signal<Filter>('pendientes');
  readonly opened = signal('');
  /** La alerta del panel, siempre con su último estado. */
  readonly current = computed(() => this.store.alerts().find(alert => alert.reference === this.opened()) ?? null);
  readonly trip = computed(() => this.current()?.trip ?? null);
  readonly pending = signal('');
  readonly error = signal('');
  readonly notice = new TimedNotice();
  readonly summary = computed(() => {
    const count = this.store.open().length;
    return count ? plural(count, 'alerta pendiente', 'alertas pendientes') : 'Todo al día';
  });
  readonly options = computed(() => {
    const total = this.store.alerts().length;
    const open = this.store.open().length;
    return [
      { value: 'pendientes' as const, label: 'Pendientes', count: open },
      { value: 'resueltas' as const, label: 'Resueltas', count: total - open },
      { value: 'todas' as const, label: 'Todas', count: total },
    ];
  });
  readonly visible = computed(() => {
    const filter = this.filter();
    return this.store.alerts().filter(alert => filter === 'todas' || (filter === 'resueltas') === (alert.state === 'resuelta'));
  });

  readonly groups = computed(() => stateOrder
    .map(state => ({ state, alerts: this.visible().filter(alert => alert.state === state) }))
    .filter(group => group.alerts.length));

  constructor() {
    void this.store.load();
    afterRenderEffect(() => {
      const reference = this.alerta();
      if (!reference || this.store.status() !== 'ready') return;
      const alert = this.store.alerts().find(item => item.reference === reference);
      if (alert) this.open(alert);
      void this.router.navigate(['/gerente/alertas'], { replaceUrl: true });
    });
  }

  open(alert: Alert): void {
    this.error.set('');
    this.opened.set(alert.reference);
    this.panel().open();
  }

  readonly imo = (alert: Alert): string => alert.reference.slice(alert.reference.indexOf(':') + 1);

  /** Días que lleva pasada la fecha prevista del viaje. */
  late(alert: Alert): string {
    const dates = alert.trip?.['fechas'];
    if (alert.state === 'resuelta' || alert.kind !== 'retraso' || !isRecord(dates)) return '';
    const eta = Date.parse(String(dates['llegadaEstimada'] ?? ''));
    const days = Number.isFinite(eta) ? -daysFromToday(eta) : 0;
    return days > 0 ? plural(days, 'día tarde', 'días tarde') : '';
  }

  attend(alert: Alert): Promise<void> {
    return this.run(alert, () => this.store.attend(alert), 'Alerta en atención.');
  }

  async resolve(alert: Alert): Promise<void> {
    const accepted = await this.confirm().ask({
      title: '¿Marcar la alerta como resuelta?',
      message: `${alert.title}. Saldrá de pendientes; el viaje y sus incidentes no cambian.`,
      accept: 'Marcar resuelta', stay: 'Dejar pendiente',
    });
    if (accepted) await this.run(alert, () => this.store.resolve(alert), 'Alerta resuelta.');
  }

  async close(alert: Alert): Promise<void> {
    const accepted = await this.confirm().ask(alert.effects.length
      ? { title: '¿Cerrar el caso?', message: `${alert.title}. La alerta se dará por resuelta y además:`, effects: alert.effects, accept: 'Cerrar caso', stay: 'Mantener abierto', tone: 'danger' }
      : { title: '¿Marcar la alerta como resuelta?', message: `${alert.title} · ${alert.detail}. Saldrá de pendientes.`, accept: 'Marcar resuelta', stay: 'Dejar pendiente' });
    if (accepted) await this.run(alert, () => this.store.close(alert), alert.effects.length ? 'Caso cerrado.' : 'Alerta resuelta.');
  }

  private async run(alert: Alert, action: () => Promise<void>, done: string): Promise<void> {
    if (this.pending()) return;
    this.pending.set(alert.reference);
    this.error.set('');
    try {
      await action();
      this.notice.show(done);
      if (this.current()?.state === 'resuelta' || !this.current()) this.panel().close();
    } catch (error) {
      this.error.set(error instanceof ApiError && error.status === 409 ? error.message : 'No pudimos guardar el cambio. Inténtalo de nuevo.');
    } finally {
      this.pending.set('');
    }
  }
}
