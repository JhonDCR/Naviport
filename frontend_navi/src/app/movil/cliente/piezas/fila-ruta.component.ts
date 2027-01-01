import { Component, computed, input, output } from '@angular/core';
import { MobileShipment } from '../../mobile.models';
import { SHIPMENT_STATUS_INFO } from '../client-shipment.mapper';
import { shipmentSummary } from '../envio-textos';
import { codigoVisible } from '../../demo.pipe';
import { llegadaEnFila, rutaDeEnvio } from '../panel-envio';

/** Color del contenedor según cómo va el envío. */
const TONOS: Record<MobileShipment['status'], { fondo: string; borde: string }> = {
  PROGRAMADO: { fondo: '#7b8ba3', borde: '#5a6a82' },
  'EN RUTA': { fondo: '#3d8bff', borde: '#0050eb' },
  RETRASADO: { fondo: '#ff9a3d', borde: '#e0610a' },
  'EN ADUANA': { fondo: '#ffd23d', borde: '#d99a00' },
  ENTREGADO: { fondo: '#3cc77f', borde: '#11864a' },
};

/** Un envío en una lista: a la izquierda la ruta con su contenedor y estado; a la derecha, los días que faltan. */
@Component({
  selector: 'app-fila-ruta',
  template: `
    <button type="button" [attr.aria-label]="resumen()" (click)="abrir.emit(envio().id)">
      <svg viewBox="0 0 44 34" aria-hidden="true" [style.--c]="tono().fondo" [style.--b]="tono().borde">
        <rect class="borde" width="44" height="30" rx="4" /><path class="borde" d="M5 30h8v4H5zM31 30h8v4h-8z" />
        @for (n of planchas; track n) { <rect [class.vacia]="n >= llenas()" [attr.x]="4 + n * 7.4" y="4" width="6.2" height="22" rx="1.2" /> }
      </svg>
      <span class="ruta">
        <b>{{ ruta() }}</b>
        <span>{{ codigo() }}, {{ estado() }}</span>
      </span>
      <span class="llegada" [class.es-tarde]="llegada().tarde">
        @if (llegada().cifra) { <strong>{{ llegada().cifra }}</strong> }
        <span>{{ llegada().nota }}</span>
      </span>
    </button>
  `,
  styles: `
    :host { display: block; }
    button { display: flex; align-items: center; justify-content: space-between; gap: 14px; width: 100%; min-height: 72px; padding: 14px 18px 14px 16px; border: 0; background: none; color: var(--np-texto); font: inherit; line-height: 1.4; text-align: left; cursor: pointer; }
    button:focus-visible { outline-offset: -3px; }
    button:active { background: var(--np-bg); }
    .ruta { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    svg { flex: none; width: 44px; height: 34px; fill: var(--c); }
    .borde { fill: var(--b); }
    .vacia { fill: #fff; opacity: 0.28; }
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
  /** El contenedor se llena con el viaje: una plancha por cada quinta parte recorrida. */
  protected readonly planchas = [0, 1, 2, 3, 4];
  protected readonly llenas = computed(() => {
    const { status, progress } = this.envio();
    return status === 'ENTREGADO' ? 5 : status === 'PROGRAMADO' ? 0 : Math.min(5, Math.max(1, Math.round(progress * 5)));
  });
  protected readonly tono = computed(() => TONOS[this.envio().status === 'EN RUTA' && this.llegada().tarde ? 'RETRASADO' : this.envio().status]);
  protected readonly codigo = computed(() => codigoVisible(this.envio().code));
  protected readonly estado = computed(() => SHIPMENT_STATUS_INFO[this.envio().status].label.toLowerCase());
  protected readonly resumen = computed(() => shipmentSummary(this.envio()));
}
