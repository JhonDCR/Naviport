import { Component, computed, input, output } from '@angular/core';
import { MobileShipment } from '../../mobile.models';
import { SHIPMENT_STATUS_INFO } from '../client-shipment.mapper';
import { shipmentSummary } from '../envio-textos';
import { codigoVisible } from '../../demo.pipe';
import { llegadaEnFila, rutaDeEnvio } from '../panel-envio';

/** Un envío en una lista: a la izquierda la ruta con su contenedor y estado; a la derecha, los días que faltan. */
@Component({
  selector: 'app-fila-ruta',
  template: `
    <button type="button" [attr.aria-label]="resumen()" (click)="abrir.emit(envio().id)">
      <span class="ruta">
        <b>{{ ruta() }}</b>
        <span>{{ codigo() }}, {{ estado() }}</span>
        @if (navega()) { <i aria-hidden="true" [class.es-tarde]="envio().status === 'RETRASADO' || llegada().tarde" [style.--p]="envio().progress"></i> }
      </span>
      <span class="llegada" [class.es-tarde]="llegada().tarde">
        @if (llegada().cifra) { <strong>{{ llegada().cifra }}</strong> }
        <span>{{ llegada().nota }}</span>
      </span>
    </button>
  `,
  styles: `
    :host { display: block; }
    button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 72px; padding: 14px 18px 14px 20px; border: 0; background: none; color: var(--np-texto); font: inherit; line-height: 1.4; text-align: left; cursor: pointer; }
    button:focus-visible { outline-offset: -3px; }
    button:active { background: var(--np-bg); }
    .ruta { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .ruta i { display: block; height: 4px; margin-top: 8px; border-radius: 2px; background: linear-gradient(var(--tono, var(--np-azul)), var(--tono, var(--np-azul))) 0 / calc(var(--p) * 100%) 100% no-repeat, var(--np-linea); }
    .ruta i.es-tarde { --tono: var(--np-rojo); }
    .ruta b { display: block; font-size: 16px; font-weight: 600; }
    .ruta span, .llegada span { color: var(--np-suave); font-size: 13px; }
    .llegada { flex: none; text-align: right; }
    .llegada strong { display: block; font-size: 19px; font-weight: 700; line-height: 1.25; letter-spacing: -0.4px; font-variant-numeric: tabular-nums; }
    .es-tarde strong { color: var(--np-rojo); }
  `,
})
export class FilaRutaComponent {
  readonly envio = input.required<MobileShipment>();
  readonly abrir = output<string>();

  protected readonly ruta = computed(() => rutaDeEnvio(this.envio()));
  protected readonly llegada = computed(() => llegadaEnFila(this.envio()));
  /** Solo lo que ya zarpó y no ha llegado tiene un avance que enseñar. */
  protected readonly navega = computed(() => !['PROGRAMADO', 'ENTREGADO'].includes(this.envio().status));
  protected readonly codigo = computed(() => codigoVisible(this.envio().code));
  protected readonly estado = computed(() => SHIPMENT_STATUS_INFO[this.envio().status].label.toLowerCase());
  protected readonly resumen = computed(() => shipmentSummary(this.envio()));
}
