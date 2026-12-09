import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayLabel, shipmentDate, shipmentRoute, shipmentState, shipmentTone, type EnvioWeb } from '../envio';

const dayMs = 86_400_000;
const tickCount = 4;
const tickFormat = new Intl.DateTimeFormat('es-EC', { day: 'numeric', month: 'short', timeZone: 'America/Guayaquil' });

/** Calendario de viajes en curso: barra de la salida a la llegada prevista y, si ya pasó, una línea de puntos hasta hoy. */
@Component({
  selector: 'app-llegadas',
  imports: [RouterLink],
  template: `
    <div class="plot" [style.--today.%]="today()">
      <div class="scale" aria-hidden="true">
        @for (tick of ticks(); track tick.at) { <span [style.left.%]="tick.at">{{ tick.label }}</span> }
        <strong [class.edge]="today() > 88">Hoy</strong>
      </div>
      <ul>
        @for (row of rows(); track row.id) {
          <li>
            <a [routerLink]="['/portal-cliente/envios', row.id]" [attr.aria-label]="row.code + ', ' + row.route + ', ' + row.state + ', llegada ' + row.eta + (row.days ? ', ' + row.days + ' días de espera' : '')">
              <span class="name"><strong>{{ row.code }}</strong><small>{{ row.route }}</small></span>
              <span class="track" [attr.data-tone]="row.tone">
                @for (tick of ticks(); track tick.at) { <i class="grid" [style.left.%]="tick.at"></i> }
                @if (row.days) { <i class="wait" [style.left.%]="row.left + row.width" [style.width.%]="row.late"></i> }
                <i class="bar" [style.left.%]="row.left" [style.width.%]="row.width"></i>
              </span>
              <span class="date"><time>{{ row.eta }}</time>@if (row.days) { <small>+{{ row.days }} {{ row.days === 1 ? 'día' : 'días' }}</small> }</span>
            </a>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    :host { --name: clamp(140px, 24%, 230px); --date: 92px; display: block; }
    .scale { position: relative; height: 26px; margin: 10px calc(var(--date) + 16px) 4px calc(var(--name) + 16px); color: var(--g-muted); font-size: .74rem; }
    .scale span { position: absolute; top: 3px; translate: -50%; white-space: nowrap; }
    .scale strong { position: absolute; z-index: 1; top: 0; left: var(--today); padding: 3px 9px; border-radius: 99px; background: var(--g-ink); color: var(--navi-surface-card); font-size: .7rem; font-weight: 600; translate: -50%; }
    .scale .edge { translate: calc(-100% + 8px); }
    a { display: grid; grid-template-columns: var(--name) minmax(0, 1fr) var(--date); align-items: center; gap: 16px; border-radius: 8px; color: var(--g-ink); text-decoration: none; }
    .name, .date { display: grid; gap: 1px; min-width: 0; padding-block: 9px; }
    .name strong { font-size: .88rem; font-weight: 600; overflow-wrap: anywhere; }
    a:hover .name strong { color: var(--web-link); }
    small, time { color: var(--g-muted); font-size: .78rem; }
    .date { text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .date time { color: var(--g-ink); font-weight: 500; }
    .track { --tone: var(--web-link); position: relative; align-self: stretch; min-height: 34px; }
    .track[data-tone='danger'] { --tone: var(--web-status-danger); }
    .track[data-tone='pending'] { --tone: var(--web-status-pending); }
    .track::after { content: ''; position: absolute; inset: 0 auto 0 var(--today); border-inline-start: 1.5px solid var(--g-ink); opacity: .55; }
    .track i { position: absolute; }
    .grid { inset-block: 0; border-inline-start: 1px solid var(--web-line); }
    .bar { top: calc(50% - 6px); height: 12px; min-width: 12px; border-radius: 6px; background: linear-gradient(90deg, color-mix(in srgb, var(--tone) 38%, var(--navi-surface-card)), var(--tone)); transition: filter 140ms; }
    a:hover .bar { filter: brightness(1.08); }
    .wait { top: calc(50% - 1px); border-block-start: 2px dotted color-mix(in srgb, var(--tone) 65%, transparent); }
    @media (max-width: 620px) {
      .scale { margin-inline: 0; }
      .scale span:first-child { translate: 0; }
      a { grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; }
      .track { grid-row: 2; grid-column: 1 / -1; min-height: 24px; }
    }
    @media (prefers-reduced-motion: reduce) { .bar { transition: none; } }
  `,
})
export class LlegadasComponent {
  readonly items = input.required<readonly EnvioWeb[]>();
  private readonly now = Date.now();

  private readonly voyages = computed(() => this.items().flatMap(item => {
    const start = shipmentDate(item.viaje.salida);
    const end = shipmentDate(item.viaje.llegadaEstimada);
    return start !== null && end !== null && end > start ? [{ item, start, end }] : [];
  }));
  readonly range = computed(() => {
    const times = this.voyages().flatMap(({ start, end }) => [start, end]);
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
  readonly rows = computed(() => this.voyages().map(({ item, start, end }) => {
    const left = this.at(start);
    const right = this.at(end);
    const days = Math.max(0, Math.floor((this.now - end) / dayMs));
    return {
      id: item.id, code: item.codigoContenedor, route: shipmentRoute(item.viaje), state: shipmentState(item.viaje),
      tone: shipmentTone(item.viaje), eta: dayLabel(end), left, width: right - left, days, late: Math.max(0, this.today() - right),
    };
  }));

  private at(time: number): number {
    const { start, end } = this.range();
    return end > start ? (time - start) / (end - start) * 100 : 0;
  }
}
