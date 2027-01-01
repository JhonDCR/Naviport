import { NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { Records } from '../api/records';
import { ApiError, SessionApi } from '../api/session-api';
import { ActionButtonComponent } from '../ui/action-button.component';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { formatDate, formatMoney, relativeDay, sentence } from '../ui/format';
import { ConfirmarIdentidad } from '../seguridad/confirmar-identidad.service';
import { avisoMantenimiento } from '../seguridad/en-curso';
import { PaginasComponent, paginate } from '../ui/paginas.component';
import { WebSkeletonComponent } from '../ui/web-skeleton.component';
import { TimedNotice, WebToastComponent } from '../ui/web-toast.component';
import { PanelDetalleComponent } from '../ui/panel-detalle.component';
import { DibujoBuqueTallerComponent } from './dibujo-buque-taller.component';
import { MantenimientoFormComponent, type Buque } from './mantenimiento-form.component';
import { buque, ordenar, situacion, situaciones, type Mantenimiento, type Situacion } from './mantenimiento';

/** Mantenimientos: página propia en Administración, pestaña de «Flota» en Gerencia (`data.embedded`). */
@Component({
  selector: 'app-web-mantenimientos',
  imports: [ActionButtonComponent, ConfirmDialogComponent, DibujoBuqueTallerComponent, IonIcon, MantenimientoFormComponent, NgTemplateOutlet, PaginasComponent, PanelDetalleComponent, WebSkeletonComponent, WebToastComponent],
  templateUrl: './web-mantenimientos.page.html',
  styleUrl: './web-mantenimientos.page.scss',
})
export class WebMantenimientosPage {
  private readonly api = inject(SessionApi);
  private readonly session = inject(WebSessionService).session;
  private readonly identity = inject(ConfirmarIdentidad);
  private readonly lifetime = new AbortController();
  private readonly confirm = viewChild.required(ConfirmDialogComponent);
  readonly form = viewChild.required(MantenimientoFormComponent);

  readonly icons = { refreshOutline };
  readonly buque = buque;
  readonly situacion = (item: Mantenimiento) => situacion(item);
  readonly situaciones = situaciones;
  readonly sentence = sentence;
  readonly date = formatDate;
  readonly relative = (value?: string) => relativeDay(value);
  readonly money = formatMoney;

  /** Dentro de otra página que ya dibuja el título. */
  readonly embedded = inject(ActivatedRoute).snapshot.data['embedded'] === true;
  readonly isAdmin = computed(() => this.session()?.usuario.rol === 'admin');
  private readonly records = new Records<Mantenimiento>('mantenimientos', 'No se pudieron consultar los mantenimientos');
  readonly items = this.records.items;
  readonly ships = signal<readonly Buque[]>([]);
  /** `?situacion=vencido` (desde Inicio) abre la lista ya filtrada. */
  readonly filter = signal<'' | Situacion>(situacionInicial(inject(ActivatedRoute).snapshot.queryParamMap.get('situacion')));
  readonly search = signal('');
  readonly options = computed(() => {
    const items = this.items() ?? [];
    const count = (value: Situacion) => items.filter(item => situacion(item) === value).length;
    return [
      { value: '' as const, label: 'Todos', count: items.length },
      { value: 'vencido' as const, label: 'Vencidos', count: count('vencido') },
      { value: 'pendiente' as const, label: 'Pendientes', count: count('pendiente') },
      { value: 'completado' as const, label: 'Completados', count: count('completado') },
    ];
  });
  readonly visible = computed(() => {
    const filter = this.filter();
    const query = this.search().trim().toLocaleLowerCase('es-EC');
    return ordenar(this.items() ?? []).filter(item => (!filter || situacion(item) === filter)
      && (!query || [buque(item).nombre, buque(item).imo, item.tipo, item.descripcion, item.responsable].some(value => value?.toLocaleLowerCase('es-EC').includes(query))));
  });
  readonly pages = paginate(this.visible, 12);
  private readonly panel = viewChild.required(PanelDetalleComponent);
  /** Trabajo abierto en el panel, siempre con sus últimos datos. */
  readonly opened = signal('');
  readonly current = computed(() => this.items()?.find(item => item._id === this.opened()) ?? null);
  readonly loading = this.records.loading;
  readonly pending = signal('');
  readonly error = this.records.error;
  readonly notice = new TimedNotice();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.load();
  }

  async load(): Promise<void> {
    if (this.loading()) return;
    // Solo Administración programa, así que solo ella necesita la lista de buques.
    if (this.isAdmin()) void this.loadShips(this.lifetime.signal);
    await this.records.load();
  }

  open(item: Mantenimiento): void {
    this.opened.set(item._id);
    this.panel().open();
  }

  async edit(item: Mantenimiento): Promise<void> {
    if (await this.identity.antesDe(`Editar mantenimiento de ${buque(item).nombre}`, avisoMantenimiento(item))) this.form().open(item);
  }

  onSaved(message: string): void {
    this.notice.show(message);
    void this.load();
  }

  async toggle(item: Mantenimiento): Promise<void> {
    const done = item.estado === 'completado';
    const ship = buque(item);
    if (done && !await this.identity.antesDe(`Reabrir mantenimiento de ${ship.nombre}`, avisoMantenimiento(item))) return;
    const accepted = await this.confirm().ask(done
      ? { title: '¿Reabrir el mantenimiento?', message: `El mantenimiento de ${ship.nombre} volverá a estar pendiente.`, accept: 'Reabrir mantenimiento', stay: 'Dejar completado' }
      : {
          title: '¿Completar el mantenimiento?', message: `El mantenimiento de ${ship.nombre} quedará completado con fecha de hoy.`,
          effects: ship.enMantenimiento ? ['El buque volverá a estar activo.'] : [], accept: 'Marcar completado', stay: 'Dejar pendiente',
        });
    if (!accepted) return;
    await this.run(item, done ? 'Mantenimiento reabierto.' : 'Mantenimiento completado.', () => this.api.call(`mantenimientos/${encodeURIComponent(item._id)}/estado`, {
      method: 'PATCH', body: done ? { estado: 'pendiente' } : { estado: 'completado', fechaReal: new Date().toISOString() }, signal: this.lifetime.signal,
    }));
  }

  async remove(item: Mantenimiento): Promise<void> {
    if (!await this.identity.antesDe(`Eliminar mantenimiento de ${buque(item).nombre}`, avisoMantenimiento(item))) return;
    const accepted = await this.confirm().ask({
      title: '¿Eliminar el mantenimiento?', message: `Se eliminará el registro de ${buque(item).nombre}. No se puede deshacer.`, accept: 'Eliminar mantenimiento', stay: 'Conservar', tone: 'danger',
    });
    if (accepted) await this.run(item, 'Mantenimiento eliminado.', () => this.api.call(`mantenimientos/${encodeURIComponent(item._id)}`, { method: 'DELETE', signal: this.lifetime.signal }));
  }

  private async run(item: Mantenimiento, done: string, action: () => Promise<unknown>): Promise<void> {
    if (this.pending()) return;
    this.pending.set(item._id);
    this.error.set('');
    try {
      await action();
      this.notice.show(done);
      await this.load();
    } catch (error) {
      if (!this.lifetime.signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos guardar el cambio. Inténtalo de nuevo.');
    } finally {
      this.pending.set('');
    }
  }

  private async loadShips(signal: AbortSignal): Promise<void> {
    try {
      const ships = await this.api.list('buques', signal);
      this.ships.set(ships.map(ship => ({ id: String(ship['_id'] ?? ship['id'] ?? ''), label: [ship['nombre'], ship['imo']].filter(Boolean).join(' · ') })));
    } catch {
      // La lista de mantenimientos sigue siendo útil sin ella.
    }
  }
}

function situacionInicial(value: string | null): '' | Situacion {
  return value && Object.hasOwn(situaciones, value) ? value as Situacion : '';
}
