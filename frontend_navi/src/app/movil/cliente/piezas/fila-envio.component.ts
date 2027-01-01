import { Component, computed, input, output } from '@angular/core';
import { SinDemoPipe } from '../../demo.pipe';
import { MobileShipment } from '../../mobile.models';
import { SHIPMENT_STATUS_INFO } from '../client-shipment.mapper';
import { ESTADO_CLASE, diaDeLlegada, routeText, shipmentSummary, sinFechaVigente } from '../envio-textos';

/**
 * Un envío en la agenda de llegadas (Inicio y Envíos): tarjeta compacta donde manda el día de llegada; al lado,
 * código, estado y ruta. Una fecha que ya no vale va tachada; lo entregado tiene su propia lista y no repite el estado. El resto se ve al abrirla.
 */
@Component({
  selector: 'app-fila-envio',
  imports: [SinDemoPipe],
  template: `
    <button type="button" class="c-tarjeta" (click)="abrir.emit(envio().id)" [attr.aria-label]="resumen()">
      <span class="fecha" [class.vencida]="vencida()">
        @if (dia(); as d) {
          <span class="fecha__dia">{{ d.dia }}</span>
          <span>{{ d.mes }}</span>
        } @else {
          <span class="fecha__dia">–</span>
          <span>sin fecha</span>
        }
      </span>
      <span class="datos">
        <span class="datos__fila">
          <span class="c-codigo">{{ envio().code | sinDemo }}</span>
          @if (envio().status !== 'ENTREGADO') { <span class="c-estado {{ clase() }}">{{ estado() }}</span> }
        </span>
        <span class="datos__ruta">{{ ruta() }}</span>
      </span>
    </button>
  `,
  styles: `
    :host { display: block; }
    .c-tarjeta { display: grid; grid-template-columns: minmax(44px, min-content) minmax(0, 1fr); gap: 14px; align-items: center; cursor: pointer; }
    .fecha { display: grid; gap: 2px; color: var(--m-ink-2); font-size: 13px; line-height: 1.3; }
    .fecha__dia { color: var(--m-ink); font-size: 28px; font-weight: 600; line-height: 1; letter-spacing: -0.04em; font-variant-numeric: tabular-nums; }
    .vencida, .vencida .fecha__dia { color: var(--m-ink-3); }
    .vencida .fecha__dia { text-decoration: line-through; text-decoration-thickness: 1.5px; }
    .datos { display: grid; gap: 3px; min-width: 0; }
    .datos__fila { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; }
    .c-codigo { font-size: 16px; line-height: 1.4; }
    .datos__ruta { color: var(--m-ink-2); font-size: 14px; line-height: 1.4; overflow-wrap: anywhere; }
  `,
})
export class FilaEnvioComponent {
  readonly envio = input.required<MobileShipment>();
  readonly abrir = output<string>();

  protected readonly dia = computed(() => diaDeLlegada(this.envio()));
  protected readonly vencida = computed(() => sinFechaVigente(this.envio()));
  protected readonly ruta = computed(() => routeText(this.envio()));
  protected readonly estado = computed(() => SHIPMENT_STATUS_INFO[this.envio().status].label);
  protected readonly clase = computed(() => ESTADO_CLASE[this.envio().status]);
  protected readonly resumen = computed(() => shipmentSummary(this.envio()));
}
