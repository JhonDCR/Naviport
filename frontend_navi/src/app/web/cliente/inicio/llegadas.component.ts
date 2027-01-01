import { Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { boat, chevronBack, chevronForward, downloadOutline } from 'ionicons/icons';
import { downloadFile } from '../../shared/ui/download-file';
import { arrivalsCalendar } from '../arrival-calendar';
import { arrivalNote, capital, dayLabel, shipmentDate, shipmentRoute, shipmentState, shipmentTone, type EnvioWeb } from '../envio';

const dayMs = 86_400_000;
/** Ecuador continental: UTC−5 todo el año. */
const ecuadorOffsetMs = 5 * 3_600_000;
const tickCount = 4;
const maxRows = 7;
const timeZone = 'America/Guayaquil';
const tickFormat = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', timeZone });
const monthFormat = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Día de Ecuador como número de días desde 1970: se compara y se coloca en el mes sin horas. */
const dayNumber = (time: number): number => Math.floor((time - ecuadorOffsetMs) / dayMs);
const monthOf = (day: number): number => { const date = new Date(day * dayMs); return date.getUTCFullYear() * 12 + date.getUTCMonth(); };
const firstDay = (month: number): number => Date.UTC(Math.floor(month / 12), month % 12, 1) / dayMs;

/**
 * Calendario de los envíos en curso, en dos vistas: «Viajes», una barra por envío con el buque en el día de hoy, y
 * «Mes», con cada llegada en su día. Al elegir un envío se abre su panel.
 */
@Component({
  selector: 'app-llegadas',
  imports: [IonIcon],
  templateUrl: './llegadas.component.html',
  styleUrl: './llegadas.component.scss',
})
export class LlegadasComponent {
  readonly items = input.required<readonly EnvioWeb[]>();
  readonly picked = output<EnvioWeb>();
  readonly icons = { boat, chevronBack, chevronForward, downloadOutline };
  readonly view = signal<'viajes' | 'mes'>('viajes');
  readonly showAll = signal(false);
  readonly weekdays = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  private readonly now = Date.now();
  private readonly todayDay = dayNumber(this.now);

  private readonly voyages = computed(() => this.items().flatMap(item => {
    const start = shipmentDate(item.viaje.salida);
    const end = shipmentDate(item.viaje.llegadaEstimada);
    return start !== null && end !== null && end > start ? [{ item, start, end }] : [];
  }));
  private readonly shown = computed(() => this.showAll() ? this.voyages() : this.voyages().slice(0, maxRows));
  readonly hidden = computed(() => this.voyages().length - this.shown().length);
  readonly range = computed(() => {
    const times = this.shown().flatMap(({ start, end }) => [start, end]);
    return { start: Math.min(this.now, ...times), end: Math.max(this.now, ...times) };
  });
  /** Marcas de fecha a intervalos regulares; se omiten las que quedarían bajo la etiqueta «Hoy». */
  readonly ticks = computed(() => {
    const { start, end } = this.range();
    return Array.from({ length: tickCount }, (_, index) => {
      const time = start + (end - start) * index / tickCount;
      return { at: this.at(time), label: tickFormat.format(time) };
    }).filter(({ at }) => Math.abs(at - this.today()) > 12);
  });
  readonly today = computed(() => this.at(this.now));
  readonly rows = computed(() => this.shown().map(({ item, start, end }) => {
    const left = this.at(start);
    const right = this.at(end);
    const days = Math.max(0, this.todayDay - dayNumber(end));
    const sailing = item.viaje.estado !== 'programado' && start <= this.now;
    return {
      item, code: item.codigoContenedor, route: shipmentRoute(item.viaje), state: shipmentState(item.viaje),
      tone: shipmentTone(item.viaje), eta: dayLabel(end), left, width: right - left, days, sailing,
      late: Math.max(0, this.today() - right),
      note: days ? `${days} ${days === 1 ? 'día' : 'días'} tarde` : arrivalNote(end, item.viaje.estado).replace(/^Llega /, ''),
      /** Parte de la barra ya navegada. */
      done: sailing ? Math.min(100, Math.max(0, (this.now - start) / (end - start) * 100)) : 0,
    };
  }));

  /** Mes a la vista; empieza en el de la próxima llegada. */
  readonly month = linkedSignal(() => monthOf(Math.max(this.todayDay, dayNumber(this.voyages().find(({ end }) => end >= this.now)?.end ?? this.now))));
  readonly monthName = computed(() => capital(monthFormat.format(firstDay(this.month()) * dayMs)));
  readonly isCurrentMonth = computed(() => this.month() === monthOf(this.todayDay));
  readonly monthCount = computed(() => this.voyages().filter(({ end }) => monthOf(dayNumber(end)) === this.month()).length);
  /** Semanas completas, de lunes a domingo. */
  readonly days = computed(() => {
    const first = firstDay(this.month());
    const length = firstDay(this.month() + 1) - first;
    // 1970-01-01 fue jueves: el desplazamiento deja el lunes en 0.
    const lead = (first + 3) % 7;
    return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, index) => {
      const day = first - lead + index;
      return {
        day, number: new Date(day * dayMs).getUTCDate(), label: dayFormat.format(day * dayMs), today: day === this.todayDay,
        outside: day < first || day >= first + length,
        arrivals: this.voyages().filter(({ end }) => dayNumber(end) === day).map(({ item }) => ({ item, tone: shipmentTone(item.viaje), state: shipmentState(item.viaje) })),
      };
    });
  });

  readonly upcoming = computed(() => this.voyages().filter(({ end }) => end > this.now));

  move(step: number): void {
    this.month.update(month => month + step);
  }

  goToday(): void {
    this.month.set(monthOf(this.todayDay));
  }

  download(): void {
    downloadFile(arrivalsCalendar(this.upcoming().map(({ item, end }) => ({ id: item.id, code: item.codigoContenedor, destination: item.viaje.destino, eta: end }))));
  }

  private at(time: number): number {
    const { start, end } = this.range();
    return end > start ? (time - start) / (end - start) * 100 : 0;
  }
}
