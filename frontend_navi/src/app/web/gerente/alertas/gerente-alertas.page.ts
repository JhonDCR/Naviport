import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { checkmarkCircleOutline, refreshOutline } from 'ionicons/icons';
import { ApiError } from '../../shared/api/session-api';
import { ConfirmDialogComponent } from '../../shared/ui/confirm-dialog.component';
import { formatDateTime, plural } from '../../shared/ui/format';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../../shared/ui/web-toast.component';
import { alertStates, type Alert } from './alerta';
import { AlertasStore } from './alertas.store';

type Filter = 'pendientes' | 'resueltas' | 'todas';

/** `/gerente/alertas`: pendientes y resueltas en una sola lista, con su seguimiento. */
@Component({
  selector: 'app-gerente-alertas',
  templateUrl: './gerente-alertas.page.html',
  styleUrl: './gerente-alertas.page.scss',
  imports: [ConfirmDialogComponent, IonIcon, RouterLink, WebSkeletonComponent, WebToastComponent],
})
export class GerenteAlertasPage {
  readonly store = inject(AlertasStore);
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  readonly states = alertStates;
  readonly icons = { checkmarkCircleOutline, refreshOutline };
  readonly dateTime = formatDateTime;
  readonly filter = signal<Filter>('pendientes');
  readonly expanded = signal('');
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

  constructor() {
    void this.store.load();
  }

  toggle(alert: Alert): void {
    this.expanded.update(reference => reference === alert.reference ? '' : alert.reference);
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
    } catch (error) {
      this.error.set(error instanceof ApiError && error.status === 409 ? error.message : 'No pudimos guardar el cambio. Inténtalo de nuevo.');
    } finally {
      this.pending.set('');
    }
  }
}
