import { Component, input, output } from '@angular/core';
import { IonIcon, IonModal } from '@ionic/angular';
import { EsDemoPipe, SinDemoPipe } from '../../demo.pipe';

/** Lo que se muestra de una inspección, venga del Inicio o de Métricas. */
export interface InspeccionVista {
  id: string;
  codigo: string;
  resultado: string;
  cuando: string;
  detalle: string;
  confianza: number;
  imagen: string | null;
  buque?: string;
}

/** Nombre completo del resultado; el servidor guarda la forma corta. */
export function nombreResultado(resultado: string): string {
  return resultado === 'OK' ? 'Correcto' : resultado === 'Sello' ? 'Sello roto' : resultado;
}

/** Tarjeta compacta de una inspección: foto, código, resultado y cuándo. El resto está en su hoja. */
@Component({
  selector: 'app-tarjeta-inspeccion',
  imports: [IonIcon, SinDemoPipe],
  template: `
    @let i = inspeccion();
    <button type="button" class="m-tarjeta" (click)="abrir.emit(i)">
      @if (i.imagen) {
        <img class="miniatura" [src]="i.imagen" alt="" (error)="fotoRota.emit(i.id)" />
      } @else {
        <span class="miniatura" aria-hidden="true"><ion-icon name="cube-outline"></ion-icon></span>
      }
      <span class="copia">
        <strong class="m-code">{{ i.codigo | sinDemo }}</strong>
        <span class="cuando">{{ i.cuando }}</span>
      </span>
      <span class="m-status" [class.m-status--ok]="i.resultado === 'OK'" [class.m-status--warn]="i.resultado === 'Sello'" [class.m-status--danger]="i.resultado === 'Avería'">{{ nombre(i.resultado) }}</span>
    </button>
  `,
  styles: `
    :host { display: block; }
    .miniatura { display: grid; flex: none; place-items: center; width: 46px; height: 46px; border-radius: 10px; background: var(--m-surface-2); color: var(--m-ink-2); font-size: 20px; object-fit: cover; }
    .copia { display: grid; flex: 1; gap: 2px; min-width: 0; }
    strong { font-size: 15.5px; font-weight: 650; overflow-wrap: anywhere; }
    .cuando { color: var(--m-ink-2); font-size: 13px; }
    .m-status { flex: none; font-size: 13px; }
  `,
})
export class TarjetaInspeccionComponent {
  readonly inspeccion = input.required<InspeccionVista>();
  readonly abrir = output<InspeccionVista>();
  readonly fotoRota = output<string>();
  protected readonly nombre = nombreResultado;
}

/** Hoja con la inspección completa: foto, observación, buque, fecha y confianza de la lectura. */
@Component({
  selector: 'app-hoja-inspeccion',
  imports: [IonIcon, IonModal, EsDemoPipe, SinDemoPipe],
  template: `
    <ion-modal [isOpen]="inspeccion() !== null" (didDismiss)="cerrar.emit()" class="m-sheet-modal" [initialBreakpoint]="1" [breakpoints]="[0, 1]">
      <ng-template>
        @if (inspeccion(); as i) {
          <div class="hoja">
            <div class="cabeza">
              <h2>{{ i.codigo | sinDemo }}@if (i.codigo | esDemo) { <span class="demo-tag">Demo</span> }</h2>
              <button type="button" class="m-icon-btn" aria-label="Cerrar inspección" (click)="cerrar.emit()"><ion-icon name="close"></ion-icon></button>
            </div>
            <span class="m-status" [class.m-status--ok]="i.resultado === 'OK'" [class.m-status--warn]="i.resultado === 'Sello'" [class.m-status--danger]="i.resultado === 'Avería'">{{ nombre(i.resultado) }}</span>
            @if (i.imagen) { <img [src]="i.imagen" [alt]="'Foto de inspección del contenedor ' + i.codigo" (error)="fotoRota.emit(i.id)" /> }
            <dl>
              <div><dt>Observación</dt><dd>{{ i.detalle | sinDemo }}</dd></div>
              @if (i.buque) { <div><dt>Buque</dt><dd>{{ i.buque | sinDemo }}</dd></div> }
              <div><dt>Registrada</dt><dd>{{ i.cuando }}</dd></div>
              @if (i.confianza > 0) { <div><dt>Lectura</dt><dd>{{ i.confianza }} % de confianza</dd></div> }
            </dl>
          </div>
        }
      </ng-template>
    </ion-modal>
  `,
  styles: `
    .hoja { display: grid; gap: 14px; padding: 22px var(--m-page-x) calc(22px + env(safe-area-inset-bottom, 0px)); background: var(--m-surface); color: var(--m-ink); }
    .cabeza { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    h2 { min-width: 0; margin: 0; font-size: 21px; font-weight: 700; overflow-wrap: anywhere; }
    .m-icon-btn { flex: none; background: var(--m-surface-2); }
    .m-status { font-size: 14px; }
    img { width: 100%; max-height: 46dvh; border-radius: 12px; background: var(--m-surface-2); object-fit: contain; }
    dl { display: grid; margin: 0; }
    dl > div { display: grid; grid-template-columns: minmax(92px, 30%) minmax(0, 1fr); gap: 12px; padding: 10px 0; }
    dl > div + div { border-top: 1px solid var(--m-line); }
    dt { color: var(--m-ink-2); font-size: 14px; }
    dd { margin: 0; font-size: 15px; font-weight: 500; line-height: 1.45; overflow-wrap: anywhere; }
  `,
})
export class HojaInspeccionComponent {
  readonly inspeccion = input<InspeccionVista | null>(null);
  readonly cerrar = output<void>();
  readonly fotoRota = output<string>();
  protected readonly nombre = nombreResultado;
}
