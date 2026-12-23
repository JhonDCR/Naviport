import { Component, booleanAttribute, computed, input, output } from '@angular/core';
import { MobileShipment } from '../../mobile.models';
import { shipmentSummary } from '../envio-textos';
import { codigoVisible } from '../../demo.pipe';
import { llegadaEnFila, rutaDeEnvio } from '../panel-envio';

/** Un envío en una lista de los paneles de Cliente: ruta con códigos, nombres y contenedor; a la derecha, días tarde o fecha. */
@Component({
  selector: 'app-fila-ruta',
  template: `
    <button type="button" [class.con-avance]="avance()" [attr.aria-label]="resumen()" (click)="abrir.emit(envio().id)">
      <span class="ruta">
        @if (ruta().codigos; as c) {
          <strong>{{ c[0] }}<i class="np-flecha"></i>{{ c[1] }}</strong>
          <span>{{ ruta().nombres }}</span>
        } @else {
          <b>{{ ruta().nombres }}</b>
        }
        <small>{{ codigo() }}</small>
      </span>
      <span class="llegada" [class.es-retraso]="llegada().tarde && envio().status === 'RETRASADO'">
        @if (llegada().cifra) { <strong>{{ llegada().cifra }}</strong> }
        <span>{{ llegada().nota }}</span>
      </span>
      @if (avance()) { <i class="avance" [class.es-retraso]="envio().status === 'RETRASADO'" [style.--p]="envio().progress"></i> }
    </button>
  `,
  styles: `
    :host { display: block; }
    button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 64px; padding: 14px 20px; border: 0; background: none; color: var(--np-texto); font: inherit; line-height: 1.4; text-align: left; cursor: pointer; }
    button:focus-visible { outline-offset: -3px; }
    button:active { background: var(--np-bg); }
    .ruta { min-width: 0; overflow-wrap: anywhere; }
    .ruta strong { display: flex; align-items: center; gap: 9px; font-size: 18px; font-weight: 700; letter-spacing: 0.3px; }
    .ruta b { font-size: 15px; font-weight: 600; }
    .ruta > span { display: block; color: var(--np-suave); font-size: 13px; }
    small { display: block; color: var(--np-suave); font-size: 12px; }
    .llegada { flex: none; max-width: 96px; text-align: right; }
    .llegada strong { display: block; font-size: 22px; font-weight: 700; line-height: 1.1; letter-spacing: -0.4px; font-variant-numeric: tabular-nums; }
    .llegada span { color: var(--np-suave); font-size: 12px; }
    .con-avance { position: relative; padding-bottom: 22px; }
    .avance { --tono: var(--np-azul); position: absolute; right: 20px; bottom: 11px; left: 20px; height: 3px; border-radius: 2px; background: linear-gradient(var(--tono), var(--tono)) 0 / calc(var(--p) * 100%) 100% no-repeat, var(--np-linea); }
    .avance.es-retraso { --tono: var(--np-rojo); }
    .es-retraso strong { color: var(--np-rojo); }
  `,
})
export class FilaRutaComponent {
  readonly envio = input.required<MobileShipment>();
  /** Dibuja debajo cuánto del viaje va recorrido. */
  readonly avance = input(false, { transform: booleanAttribute });
  readonly abrir = output<string>();

  protected readonly ruta = computed(() => rutaDeEnvio(this.envio()));
  protected readonly llegada = computed(() => llegadaEnFila(this.envio()));
  protected readonly codigo = computed(() => codigoVisible(this.envio().code));
  protected readonly resumen = computed(() => `${shipmentSummary(this.envio())}${this.avance() ? `. Avance: ${Math.round(this.envio().progress * 100)} %` : ''}`);
}
