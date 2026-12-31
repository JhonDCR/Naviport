import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { boat } from 'ionicons/icons';
import { dayLabel, portCity, shipmentDate, shipmentProgress, shipmentTone, type Viaje } from './envio';

/** Recorrido de un envío: puerto de origen, avance estimado y puerto de destino con sus fechas. */
@Component({
  selector: 'app-ruta-envio',
  imports: [IonIcon],
  template: `
    <div class="end">
      <strong>{{ origin() }}</strong>
      <span>Salida · {{ day(departure()) }}</span>
    </div>
    <div class="line" [attr.data-tone]="tone()" [style.--progress]="progress() ?? 0" aria-hidden="true">
      <i></i>
      @if (progress() !== null) { <ion-icon [icon]="ship" /> }
    </div>
    <div class="end end-destination">
      <strong>{{ destination() }}</strong>
      <span>{{ arrived() ? 'Llegada' : 'Prevista' }} · {{ day(arrival()) }}</span>
    </div>
  `,
  styles: `
    :host { display: grid; grid-template-columns: auto minmax(60px, 1fr) auto; align-items: center; gap: 8px clamp(14px, 2.5vw, 32px); }
    .end { display: grid; gap: 2px; min-width: 0; }
    .end-destination { text-align: end; }
    strong { font-size: clamp(1rem, .9rem + .5vw, 1.3rem); font-weight: 600; letter-spacing: -.01em; overflow-wrap: anywhere; }
    span { color: var(--g-muted); font-size: .8rem; }
    .line { --tone: var(--web-action); position: relative; height: 4px; border-radius: 2px; background: var(--web-line); }
    .line[data-tone='danger'] { --tone: var(--web-status-danger); }
    .line[data-tone='success'] { --tone: var(--web-status-success); }
    .line i { position: absolute; inset: 0 auto 0 0; width: calc(var(--progress) * 100%); border-radius: inherit; background: var(--tone); }
    ion-icon {
      position: absolute; top: 50%; left: calc(var(--progress) * 100%);
      padding: 6px; border-radius: 50%; background: var(--tone); color: #fff; font-size: 1rem; translate: -50% -50%;
    }
    .line:is([data-tone='danger'], [data-tone='success']) ion-icon { color: var(--navi-surface-card); }
    @media (max-width: 620px) {
      :host { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px 12px; }
      .line { grid-row: 1; grid-column: 1 / -1; margin: 14px 14px 0; }
      .end { align-self: start; }
    }
  `,
})
export class RutaEnvioComponent {
  readonly voyage = input.required<Viaje>();
  readonly departs = input<string | null>();
  readonly arrives = input<string | null>();
  readonly ship = boat;
  readonly day = dayLabel;
  readonly origin = computed(() => portCity(this.voyage().origen) ?? 'Por confirmar');
  readonly destination = computed(() => portCity(this.voyage().destino) ?? 'Por confirmar');
  readonly departure = computed(() => shipmentDate(this.departs()));
  readonly arrival = computed(() => shipmentDate(this.arrives()));
  readonly arrived = computed(() => this.voyage().estado === 'finalizado');
  readonly tone = computed(() => shipmentTone(this.voyage()));
  readonly progress = computed(() => shipmentProgress(this.voyage(), this.departure(), this.arrival()));
}
