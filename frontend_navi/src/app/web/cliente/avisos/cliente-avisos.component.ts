import { Component, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { checkmark, chevronForward, notificationsOutline } from 'ionicons/icons';
import { formatDateTime } from '../../shared/ui/format';
import { PanelDetalleComponent } from '../../shared/ui/panel-detalle.component';
import { AvisosPendientes } from '../avisos-pendientes.service';
import { dayLabel } from '../envio';
import { VacioComponent } from '../vacio.component';
import { claseDeAviso, destinoDeAviso, haceCuanto, iconoDeAviso, tituloDeAviso, tonoDeAviso, type Aviso } from './aviso';

const filters = [
  { value: 'todos', label: 'Todos' },
  { value: 'sin-leer', label: 'Sin leer' },
  { value: 'envios', label: 'Envíos' },
  { value: 'cotizaciones', label: 'Cotizaciones' },
  { value: 'consultas', label: 'Consultas' },
] as const;
type Filtro = (typeof filters)[number]['value'];
const pageSize = 20;
const kinds = { envios: 'Aviso de envío', cotizaciones: 'Aviso de cotización', consultas: 'Respuesta a tu consulta', otros: 'Aviso' };

/** Avisos de la cuenta: se abren en un panel con el mensaje completo y quedan leídos al abrirlos. */
@Component({
  selector: 'app-cliente-avisos',
  imports: [IonIcon, PanelDetalleComponent, RouterLink, VacioComponent],
  templateUrl: './cliente-avisos.component.html',
  styleUrl: './cliente-avisos.component.scss',
})
export class ClienteAvisosComponent {
  private readonly panel = viewChild.required(PanelDetalleComponent);
  readonly store = inject(AvisosPendientes);
  readonly icons = { checkmark, chevronForward, notificationsOutline };
  readonly icon = iconoDeAviso;
  readonly title = tituloDeAviso;
  readonly tone = tonoDeAviso;
  readonly when = haceCuanto;
  readonly moment = formatDateTime;
  readonly filter = signal<Filtro>('todos');
  readonly limit = linkedSignal({ source: this.filter, computation: () => pageSize });
  readonly opened = signal<Aviso | null>(null);
  readonly target = computed(() => { const notice = this.opened(); return notice && destinoDeAviso(notice); });
  readonly kind = computed(() => { const notice = this.opened(); return notice ? kinds[claseDeAviso(notice)] : 'Aviso'; });
  readonly notices = computed(() => this.store.avisos() ?? []);
  readonly options = computed(() => filters
    .map(option => ({ ...option, count: this.notices().filter(item => this.matches(item, option.value)).length }))
    .filter(option => option.count || option.value === 'todos' || option.value === 'sin-leer' || option.value === this.filter()));
  readonly visible = computed(() => this.notices().filter(item => this.matches(item, this.filter())));
  /** Avisos a la vista, agrupados por día. */
  readonly groups = computed(() => {
    const groups: { day: string; items: Aviso[] }[] = [];
    for (const item of this.visible().slice(0, this.limit())) {
      const day = dayLabel(item.fecha);
      if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
      groups.at(-1)?.items.push(item);
    }
    const today = dayLabel(Date.now());
    return groups.map(group => ({ ...group, label: group.day === today ? 'Hoy' : group.day }));
  });

  private matches(notice: Aviso, filter: Filtro): boolean {
    if (filter === 'todos') return true;
    return filter === 'sin-leer' ? !notice.leida : claseDeAviso(notice) === filter;
  }

  open(notice: Aviso): void {
    this.opened.set(notice);
    this.panel().open();
    void this.store.leer(notice);
  }

  showMore(): void {
    this.limit.update(limit => limit + pageSize);
  }
}
