import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { searchOutline } from 'ionicons/icons';

/** Búsqueda rápida: lleva a Envíos con el texto ya aplicado. */
@Component({
  selector: 'app-buscar-envio',
  imports: [IonIcon],
  template: `
    <form role="search" (submit)="$event.preventDefault(); go(query)">
      <ion-icon [icon]="icon" aria-hidden="true" />
      <input #query type="search" enterkeyhint="search" aria-label="Buscar envío" placeholder="Contenedor, buque o puerto">
    </form>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    form { display: flex; align-items: center; gap: 8px; height: 40px; padding-inline: 12px; border: 1px solid transparent; border-radius: 99px; background: var(--navi-bg-app); color: var(--g-muted); transition: border-color 150ms, background-color 150ms, box-shadow 150ms; }
    form:hover { border-color: var(--web-line); }
    form:focus-within { border-color: var(--web-link); background: var(--navi-surface-card); box-shadow: 0 0 0 3px color-mix(in srgb, var(--web-link) 18%, transparent); }
    ion-icon { flex: none; font-size: 1.05rem; }
    form input:is(:focus, :focus-visible) { outline: none; }
    input { width: 100%; min-width: 0; padding: 0; border: 0; appearance: none; background: transparent; color: var(--g-ink); font: inherit; font-size: .86rem; }
  `,
})
export class BuscarEnvioComponent {
  private readonly router = inject(Router);
  readonly icon = searchOutline;

  go(input: HTMLInputElement): void {
    const buscar = input.value.trim();
    if (!buscar) return;
    input.value = '';
    input.blur();
    void this.router.navigate(['/portal-cliente/envios'], { queryParams: { buscar } });
  }
}
