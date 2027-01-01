import { Component, inject, input, output, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonModal } from '@ionic/angular';
import { compartirTexto } from '../../compartir';
import { codigoVisible, EsDemoPipe, sinDemo, SinDemoPipe } from '../../demo.pipe';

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

/** Color del resultado en los paneles. */
export const CLASE_RESULTADO: Record<string, string> = { OK: 'es-ok', Sello: 'es-sello', 'Avería': 'es-retraso' };

/** Una inspección en una lista: contenedor, cuándo y resultado. La foto y el resto están en su hoja. */
@Component({
  selector: 'app-fila-inspeccion',
  template: `
    @let i = inspeccion();
    <button type="button" class="np-fila" (click)="abrir.emit(i)">
      <span><b>{{ codigo(i.codigo) }}</b><span>{{ i.cuando }}</span></span>
      <em class="np-st {{ clase[i.resultado] }}">{{ nombre(i.resultado) }}</em>
    </button>
  `,
  styles: ':host { display: block; }',
})
export class FilaInspeccionComponent {
  readonly inspeccion = input.required<InspeccionVista>();
  readonly abrir = output<InspeccionVista>();
  protected readonly nombre = nombreResultado;
  protected readonly clase = CLASE_RESULTADO;
  protected readonly codigo = codigoVisible;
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
            <div class="botones">
              <button type="button" class="navi-btn navi-btn--primary" (click)="otraVez(i)">Revisar otra vez</button>
              <button type="button" class="navi-btn suave" (click)="compartir(i)">{{ copiado() ? 'Copiado' : 'Compartir' }}</button>
            </div>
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
    .botones { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .suave { background: var(--m-surface-2); color: var(--m-ink); }
    dd { margin: 0; font-size: 15px; font-weight: 500; line-height: 1.45; overflow-wrap: anywhere; }
  `,
})
export class HojaInspeccionComponent {
  readonly inspeccion = input<InspeccionVista | null>(null);
  readonly cerrar = output<void>();
  readonly fotoRota = output<string>();
  protected readonly nombre = nombreResultado;
  protected readonly copiado = signal(false);
  private readonly router = inject(Router);

  protected otraVez(i: InspeccionVista): void {
    this.cerrar.emit();
    void this.router.navigate(['/operador/escaner'], { queryParams: { codigo: i.codigo.replace(/^#/, '') } });
  }

  protected async compartir(i: InspeccionVista): Promise<void> {
    const codigo = codigoVisible(i.codigo);
    const resultado = await compartirTexto(`Inspección ${codigo}`, `Contenedor ${codigo}: ${nombreResultado(i.resultado).toLowerCase()}\n${sinDemo(i.detalle)}`);
    if (resultado !== 'copiado') return;
    this.copiado.set(true);
    setTimeout(() => this.copiado.set(false), 2000);
  }
}
