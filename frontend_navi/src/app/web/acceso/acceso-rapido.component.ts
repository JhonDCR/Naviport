import { Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { briefcaseOutline, cubeOutline, shieldCheckmarkOutline } from 'ionicons/icons';

export interface QuickAccount {
  /** Sigla visible. */
  code: string;
  /** Nombre completo del rol, para el lector de pantalla y el texto de ayuda. */
  role: string;
  email: string;
  icon: string;
}

/** Cuentas de demostración del entorno de prueba. */
export const quickAccounts: readonly QuickAccount[] = [
  { code: 'CLI', role: 'Cliente', email: 'contacto@garyindustries.com', icon: cubeOutline },
  { code: 'ADM', role: 'Administrador', email: 'admin@naviport.com', icon: shieldCheckmarkOutline },
  { code: 'GER', role: 'Gerente', email: 'gerente@naviport.com', icon: briefcaseOutline },
];

/**
 * Acceso rápido por rol, en una sola fila compacta. Es independiente del formulario: para retirarlo basta con
 * quitar `<app-acceso-rapido>` de la plantilla de acceso; nada más depende de él.
 */
@Component({
  selector: 'app-acceso-rapido',
  imports: [IonIcon],
  template: `
    <div class="quick" role="group" aria-labelledby="quick-title">
      <span id="quick-title" class="quick-title">Acceso de prueba</span>
      <div class="quick-roles">
        @for (account of accounts; track account.code) {
          <button type="button" [disabled]="busy()" [title]="'Entrar como ' + account.role"
            [attr.aria-label]="'Entrar como ' + account.role" (click)="pick.emit(account)">
            <ion-icon [icon]="account.icon" aria-hidden="true" />{{ account.code }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    .quick { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
    .quick-title { color: var(--navi-text-secundario); font-size: .76rem; font-weight: 600; letter-spacing: .02em; }
    .quick-roles { display: flex; gap: 6px; }
    button {
      display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 10px;
      border: 1px solid var(--web-line); border-radius: 999px; background: transparent; color: var(--navi-text-principal);
      font: inherit; font-size: .74rem; font-weight: 700; letter-spacing: .06em; cursor: pointer;
      transition: border-color 140ms ease-out, background-color 140ms ease-out, color 140ms ease-out;
    }
    button ion-icon { font-size: .95rem; color: var(--navi-text-secundario); transition: color 140ms ease-out; }
    button:hover:not(:disabled) { border-color: var(--web-link); color: var(--web-link); }
    button:hover:not(:disabled) ion-icon { color: var(--web-link); }
    button:focus-visible { outline: var(--web-focus); outline-offset: 2px; }
    button:disabled { opacity: .55; cursor: wait; }
  `,
})
export class AccesoRapidoComponent {
  readonly busy = input(false);
  readonly pick = output<QuickAccount>();
  readonly accounts = quickAccounts;
}
