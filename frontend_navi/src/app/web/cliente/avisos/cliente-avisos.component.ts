import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { alertCircleOutline, boatOutline, checkmark, documentTextOutline, locationOutline, notificationsOutline } from 'ionicons/icons';
import { dayLabel } from '../envio';
import { VacioComponent } from '../vacio.component';

export interface Aviso {
  id: string;
  tipo?: string;
  titulo: string;
  mensaje: string;
  codigoContenedor?: string | null;
  fecha: string;
  leida: boolean;
}

const filters = [
  { value: 'todos', label: 'Todos' },
  { value: 'sin-leer', label: 'Sin leer' },
  { value: 'envios', label: 'Envíos' },
  { value: 'cotizaciones', label: 'Cotizaciones' },
] as const;
type Filtro = (typeof filters)[number]['value'];
const pageSize = 20;
const typeIcons: Record<string, string> = { retraso: alertCircleOutline, arribo_proximo: boatOutline, evento_timeline: locationOutline };

/** Avisos de la cuenta: cada uno lleva directo a su envío o cotización. */
@Component({
  selector: 'app-cliente-avisos',
  imports: [IonIcon, RouterLink, VacioComponent],
  templateUrl: './cliente-avisos.component.html',
  styleUrl: './cliente-avisos.component.scss',
})
export class ClienteAvisosComponent {
  readonly notices = input.required<readonly Aviso[]>();
  readonly error = input('');
  readonly pending = input<string | null>(null);
  readonly markingAll = input(false);
  readonly read = output<Aviso>();
  readonly readAll = output<void>();
  readonly icons = { checkmark, notificationsOutline };
  readonly day = dayLabel;
  readonly filter = signal<Filtro>('todos');
  readonly limit = linkedSignal({ source: this.filter, computation: () => pageSize });
  private readonly sorted = computed(() => [...this.notices()].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha)));
  readonly unread = computed(() => this.sorted().filter(item => !item.leida));
  readonly options = computed(() => filters.map(option => ({ ...option, count: this.sorted().filter(item => this.matches(item, option.value)).length })));
  readonly visible = computed(() => this.sorted().filter(item => this.matches(item, this.filter())));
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
    switch (filter) {
      case 'todos': return true;
      case 'sin-leer': return !notice.leida;
      case 'cotizaciones': return this.quoteId(notice) !== null;
      case 'envios': return !!notice.codigoContenedor;
    }
  }

  icon(notice: Aviso): string {
    return this.quoteId(notice) ? documentTextOutline : typeIcons[notice.tipo ?? ''] ?? notificationsOutline;
  }

  /** Los avisos de cotización comparten ID con la cotización que anuncian. */
  quoteId(notice: Aviso): string | null {
    return notice.tipo === 'sistema' && /^Cotización (aprobada|rechazada)$/u.test(notice.titulo)
      && /^[a-f\d]{24}$/i.test(notice.id) ? notice.id : null;
  }

  showMore(): void {
    this.limit.update(limit => limit + pageSize);
  }
}
