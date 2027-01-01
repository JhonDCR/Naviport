import { Component, computed, input, output, signal } from '@angular/core';
import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import { dia } from '../../llegada';
import { MobileShipment } from '../../mobile.models';
import { FilaRutaComponent } from './fila-ruta.component';

const DIAS = 28;
const SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Las próximas cuatro semanas en una tira: los días con llegada van marcados y al tocarlos se ve qué llega. */
@Component({
  selector: 'app-calendario-llegadas',
  imports: [FilaRutaComponent],
  template: `
    <div class="tira" role="group" aria-label="Llegadas de las próximas cuatro semanas">
      @for (d of dias(); track d.numero) {
        <button type="button" [class.con-llegada]="d.envios.length" [class.es-hoy]="$first" [attr.aria-pressed]="d.numero === elegido()" [disabled]="!d.envios.length" [attr.aria-label]="d.leido" (click)="tocado.set(d.numero)">
          <small>{{ $first ? 'hoy' : d.semana }}</small><b>{{ d.fecha }}</b>
          <i aria-hidden="true">@for (envio of d.envios.slice(0, 3); track envio.id) { <span [class.es-tarde]="envio.status === 'RETRASADO'"></span> }</i>
        </button>
      }
    </div>
    @if (delDia(); as d) {
      <div class="np-lista">@for (envio of d.envios; track envio.id) { <app-fila-ruta [envio]="envio" (abrir)="abrir.emit($event)" /> }</div>
    }
  `,
  styles: `
    :host { display: block; }
    .tira { display: flex; gap: 6px; padding: 2px var(--m-page-x) 12px; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
    button { display: grid; flex: 0 0 50px; justify-items: center; align-content: start; gap: 1px; height: 74px; padding: 9px 0 0; border: 0; border-radius: 14px; background: none; color: var(--np-suave); font: inherit; scroll-snap-align: start; scroll-margin-left: var(--m-page-x); }
    small { font-size: 12px; }
    b { font-size: 18px; font-weight: 500; line-height: 1.25; font-variant-numeric: tabular-nums; }
    i { display: flex; gap: 3px; height: 7px; margin-top: 4px; }
    i span { width: 7px; height: 7px; border-radius: 50%; background: var(--np-azul); }
    i .es-tarde { background: var(--np-rojo); }
    .con-llegada { background: var(--np-superficie); cursor: pointer; }
    .con-llegada b { color: var(--np-texto); font-weight: 700; }
    .es-hoy small { color: var(--np-texto); font-weight: 700; }
    [aria-pressed='true'] { background: var(--np-tinta); color: var(--np-sobre-tinta); b, small { color: inherit; } i span { background: currentColor; } }
  `,
})
export class CalendarioLlegadasComponent {
  readonly envios = input.required<readonly MobileShipment[]>();
  readonly abrir = output<string>();
  protected readonly tocado = signal<number | null>(null);

  protected readonly dias = computed(() => {
    const hoy = dia(fechaCorta(new Date())) ?? 0;
    return Array.from({ length: DIAS }, (_, i) => {
      const numero = hoy + i;
      const fecha = new Date(numero * 86_400_000);
      const envios = this.envios().filter((envio) => envio.status !== 'ENTREGADO' && dia(envio.arrivalDate) === numero);
      const nombre = `${fecha.getUTCDate()} de ${MESES[fecha.getUTCMonth()]}`;
      return { numero, semana: SEMANA[fecha.getUTCDay()], fecha: fecha.getUTCDate(), envios, leido: envios.length ? `${nombre}, ${envios.length === 1 ? 'llega un envío' : `llegan ${envios.length} envíos`}` : nombre };
    });
  });
  protected readonly elegido = computed(() => {
    const conLlegada = this.dias().filter(({ envios }) => envios.length);
    return (conLlegada.find(({ numero }) => numero === this.tocado()) ?? conLlegada[0])?.numero ?? null;
  });
  protected readonly delDia = computed(() => this.dias().find(({ numero }) => numero === this.elegido()) ?? null);
}

/** ¿Hay alguna llegada que mostrar en la tira? */
export function hayLlegadas(envios: readonly MobileShipment[], ahora = new Date()): boolean {
  const hoy = dia(fechaCorta(ahora)) ?? 0;
  return envios.some((envio) => {
    const llegada = dia(envio.arrivalDate);
    return envio.status !== 'ENTREGADO' && llegada !== null && llegada >= hoy && llegada < hoy + DIAS;
  });
}
