import { Component, computed, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { briefcaseOutline, cubeOutline, scanOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import type { AccesoDemo, ContextoAcceso, QuickAccount } from '../../../core/acceso-demo.model';
import { ACCESO_DEMO } from '../../../../environments/acceso-demo';

export type { ContextoAcceso, QuickAccount } from '../../../core/acceso-demo.model';

const ICONOS: Record<string, string> = {
  CLI: cubeOutline,
  OPE: scanOutline,
  ADM: shieldCheckmarkOutline,
  GER: briefcaseOutline,
};

/** Cuentas de prueba del contexto; vacío en producción (`ACCESO_DEMO` es `null`). */
export function cuentasDe(contexto: ContextoAcceso, demo: AccesoDemo | null = ACCESO_DEMO): readonly QuickAccount[] {
  return demo?.cuentas.filter((account) => account.contextos.includes(contexto)) ?? [];
}

/** `true` si este build incluye el acceso de prueba. Las plantillas solo montan el componente en ese caso. */
export const accesoDemoDisponible = ACCESO_DEMO !== null;

/** Contraseña de las cuentas de prueba, o `null` en producción. */
export function contrasenaDemo(): string | null {
  return ACCESO_DEMO?.password ?? null;
}

/**
 * Acceso rápido por rol, en una sola fila compacta. Es independiente del formulario y solo se monta cuando
 * `accesoDemoDisponible` (desarrollo); en producción no existe ni la fila ni la contraseña.
 */
@Component({
  selector: 'app-acceso-rapido',
  imports: [IonIcon],
  host: { '[class.is-movil]': "contexto() === 'movil'" },
  template: `
    <div class="quick" role="group" aria-labelledby="quick-title">
      <span id="quick-title" class="quick-title">Acceso de prueba</span>
      <div class="quick-roles">
        @for (account of accounts(); track account.code) {
          <button type="button" [disabled]="busy()" [title]="'Entrar como ' + account.role"
            [attr.aria-label]="'Entrar como ' + account.role" (click)="pick.emit(account)">
            <ion-icon [icon]="iconos[account.code]" aria-hidden="true" />{{ contexto() === 'movil' ? account.role : account.code }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .quick { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
    .quick-title { color: var(--navi-text-secundario); font-size: .76rem; font-weight: 600; letter-spacing: .02em; }
    .quick-roles { display: flex; gap: 6px; }
    button {
      display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px;
      border: 1px solid var(--web-line, var(--navi-line, #e6ebf1)); border-radius: 999px; background: transparent;
      color: var(--navi-text-principal); font: inherit; font-size: .74rem; font-weight: 700; letter-spacing: .06em; cursor: pointer;
      transition: border-color 140ms ease-out, background-color 140ms ease-out, color 140ms ease-out;
    }
    button ion-icon { font-size: .95rem; color: var(--navi-text-secundario); transition: color 140ms ease-out; }
    button:hover:not(:disabled) { border-color: var(--web-link, var(--navi-color-primary)); color: var(--web-link, var(--navi-color-primary)); }
    button:hover:not(:disabled) ion-icon { color: var(--web-link, var(--navi-color-primary)); }
    button:focus-visible { outline: var(--web-focus, 2px solid rgb(0 92 255 / 55%)); outline-offset: 2px; }
    button:disabled { opacity: .55; cursor: wait; }

    /* Móvil: título pequeño y dos botones anchos sobre el fondo neutro, con zona táctil de 44 px. */
    :host(.is-movil) .quick { flex-wrap: nowrap; justify-content: center; gap: 4px; }
    :host(.is-movil) .quick-title { color: var(--m-ink-3); font-size: 13px; letter-spacing: 0; }
    :host(.is-movil) .quick-title::after { content: ':'; }
    :host(.is-movil) .quick-roles { gap: 0; }
    :host(.is-movil) button {
      height: 44px; padding: 0 8px; border: 0; border-radius: 10px; background: none;
      color: var(--m-ink-2); font-size: 13px; font-weight: 600; letter-spacing: 0;
    }
    :host(.is-movil) button:hover:not(:disabled) { color: var(--m-ink); }
    :host(.is-movil) button ion-icon { display: none; }
  `,
})
export class AccesoRapidoComponent {
  readonly busy = input(false);
  readonly contexto = input<ContextoAcceso>('web');
  readonly pick = output<QuickAccount>();
  readonly accounts = computed(() => cuentasDe(this.contexto()));
  protected readonly iconos = ICONOS;
}
