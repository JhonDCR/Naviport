import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';
import { guardarHechos, leerHechos, preparativos } from './preparativos';

/** Lista para tener todo a punto cuando llegue la carga; lo marcado se guarda en el teléfono. */
@Component({
  selector: 'app-preparativos',
  imports: [IonIcon],
  template: `
    @if (pasos().length) {
      <section class="c-grupo">
        <h2 class="c-grupo__titulo"><span>Prepara la llegada</span><span>{{ listos() }} de {{ pasos().length }}</span></h2>
        <ul class="c-tarjeta">
          @for (paso of pasos(); track paso.id) {
            @let hecho = hechos().has(paso.id);
            <li><button type="button" role="checkbox" [attr.aria-checked]="hecho" (click)="marcar(paso.id)">
              <i aria-hidden="true">@if (hecho) { <ion-icon name="checkmark"></ion-icon> }</i>
              <span><b>{{ paso.titulo }}</b>@if (!hecho) { <span>{{ paso.detalle }}</span><small [class.pronto]="paso.pronto">{{ paso.cuando }}</small> }</span>
            </button></li>
          }
        </ul>
        <p>Es una guía. Tu agente puede pedirte algo más.</p>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    ul { margin: 0; padding-block: 4px; list-style: none; }
    li + li { border-top: 1px solid var(--m-line); }
    button { display: flex; align-items: flex-start; gap: 12px; width: 100%; min-height: 56px; padding: 12px 0; border: 0; background: none; color: var(--m-ink); font: inherit; text-align: left; cursor: pointer; }
    i { display: grid; flex: none; place-items: center; width: 24px; height: 24px; border: 2px solid var(--m-ink-3); border-radius: 7px; box-sizing: border-box; font-size: 17px; }
    button > span { flex: 1; min-width: 0; }
    b { display: block; font-size: 15px; font-weight: 600; line-height: 1.55; }
    span > span { display: block; color: var(--m-ink-2); font-size: 13.5px; line-height: 1.4; }
    small { display: block; padding-top: 2px; color: var(--m-ink-2); font-size: 13px; }
    .pronto { color: var(--m-danger); font-weight: 600; }
    [aria-checked='true'] { align-items: center; i { border-color: var(--m-ok); background: var(--m-ok); color: var(--m-surface); } b { color: var(--m-ink-2); font-weight: 500; } }
    p { margin: 10px 0 0; color: var(--m-ink-2); font-size: 13px; }
  `,
})
export class PreparativosComponent {
  private readonly haptics = inject(HapticsNativeService);
  readonly envio = input.required<string>();
  readonly llegada = input.required<string>();

  protected readonly pasos = computed(() => preparativos(this.llegada()));
  protected readonly hechos = linkedSignal(() => leerHechos(this.envio()));
  protected readonly listos = computed(() => this.pasos().filter(({ id }) => this.hechos().has(id)).length);

  protected marcar(id: string): void {
    const hechos = new Set(this.hechos());
    if (!hechos.delete(id)) hechos.add(id);
    this.hechos.set(hechos);
    guardarHechos(this.envio(), hechos);
    if (this.listos() === this.pasos().length) void this.haptics.notifySuccess();
  }
}
