import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { refreshOutline } from 'ionicons/icons';
import { SessionApi } from '../../shared/api/session-api';
import { generadoEl, tablaExcel } from '../../shared/documentos/tabla-excel';
import { BoardDateFilterComponent, invalidBoardRange, type BoardDateRange } from '../../shared/paneles/board-date-filter.component';
import { downloadFile } from '../../shared/ui/download-file';
import { fileDay, formatDateTime, formatLongDate, formatTime, plural, relativeDay, sentence } from '../../shared/ui/format';
import { PaginasComponent, paginate } from '../../shared/ui/paginas.component';
import { WebSkeletonComponent } from '../../shared/ui/web-skeleton.component';
import { iniciales } from '../../shared/soporte/conversacion';
import { auditEvents, userNames, type AuditEvent } from './evento-auditoria';

type Kind = '' | 'cambios' | 'accesos';
const limit = 200;
const empty: BoardDateRange = { from: '', to: '' };

/** `/admin/auditoria`: quién hizo qué, agrupado por día. */
@Component({
  selector: 'app-admin-auditoria',
  imports: [BoardDateFilterComponent, IonIcon, PaginasComponent, RouterLink, WebSkeletonComponent],
  templateUrl: './admin-auditoria.page.html',
  styleUrl: './admin-auditoria.page.scss',
})
export class AdminAuditoriaPage {
  private readonly api = inject(SessionApi);
  private readonly lifetime = new AbortController();
  readonly icons = { refreshOutline };
  readonly initials = iniciales;
  readonly time = formatTime;
  readonly limit = limit;
  readonly events = signal<AuditEvent[] | null>(null);
  readonly loading = signal(false);
  readonly exporting = signal(false);
  readonly error = signal('');
  readonly search = signal('');
  readonly person = signal('');
  readonly kind = signal<Kind>('');
  readonly range = signal<BoardDateRange>(empty);
  readonly people = computed(() => [...new Set((this.events() ?? []).map(event => event.who))].sort((a, b) => a.localeCompare(b, 'es')));
  readonly kinds = computed(() => {
    const events = this.events() ?? [];
    const access = events.filter(event => event.access).length;
    return [
      { value: '' as const, label: 'Todo', count: events.length },
      { value: 'cambios' as const, label: 'Cambios', count: events.length - access },
      { value: 'accesos' as const, label: 'Accesos', count: access },
    ];
  });
  readonly filtering = computed(() => !!(this.search().trim() || this.person() || this.kind() || this.range().from || this.range().to));
  readonly visible = computed(() => {
    const query = this.search().trim().toLocaleLowerCase('es');
    const { from, to } = invalidBoardRange(this.range()) ? empty : this.range();
    return (this.events() ?? []).filter(event => (!this.kind() || event.access === (this.kind() === 'accesos'))
      && (!this.person() || event.who === this.person()) && (!from || event.day >= from) && (!to || (!!event.day && event.day <= to))
      && (!query || [event.action, event.who, event.detail, event.section].some(value => value.toLocaleLowerCase('es').includes(query))));
  });
  readonly pages = paginate(this.visible, 20);
  readonly days = computed(() => {
    const groups: { day: string; label: string; events: AuditEvent[] }[] = [];
    for (const event of this.pages.rows()) {
      if (groups.at(-1)?.day !== event.day) groups.push({ day: event.day, label: this.dayLabel(event), events: [] });
      groups.at(-1)!.events.push(event);
    }
    return groups;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    void this.load();
  }

  async load(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    const { signal } = this.lifetime;
    try {
      // Sin la lista de cuentas la actividad se muestra igual.
      const [rows, users] = await Promise.all([this.api.list(`auth/auditoria?limite=${limit}`, signal), this.api.list('auth/usuarios', signal).catch(() => [])]);
      this.events.set(auditEvents(rows, userNames(users)));
    } catch {
      if (!signal.aborted) this.error.set('No pudimos consultar la actividad.');
    } finally {
      this.loading.set(false);
    }
  }

  clear(): void {
    this.search.set('');
    this.person.set('');
    this.kind.set('');
    this.range.set(empty);
  }

  async exportExcel(): Promise<void> {
    const events = this.visible();
    if (!events.length || this.exporting()) return;
    this.exporting.set(true);
    try {
      downloadFile(await tablaExcel({
        name: 'Auditoría', title: 'Auditoría', context: [['Generado', generadoEl()], ['Incluye', plural(events.length, 'evento', 'eventos')]],
        headers: ['Fecha y hora', 'Usuario', 'Acción', 'Detalle', 'Sección', 'Veces'],
        rows: events.map(event => [formatDateTime(event.time), event.who, event.action, event.detail, event.section, event.times]),
        filename: `naviport-auditoria-${fileDay()}.xlsx`,
      }));
    } catch {
      this.error.set('No pudimos generar el archivo de Excel.');
    } finally {
      this.exporting.set(false);
    }
  }

  private dayLabel({ time }: AuditEvent): string {
    if (!time) return 'Sin fecha';
    const day = relativeDay(time);
    return day === 'hoy' || day === 'ayer' ? `${sentence(day)} · ${formatLongDate(time).toLocaleLowerCase('es')}` : formatLongDate(time);
  }
}
