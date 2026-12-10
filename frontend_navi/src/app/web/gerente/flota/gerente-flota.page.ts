import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

/** `/gerente/flota`: buques y sus mantenimientos, cada uno en su pestaña. */
@Component({
  selector: 'app-gerente-flota',
  template: `
    <header class="g-page-head">
      <h1>Flota</h1>
      <nav class="g-segments" aria-label="Secciones de flota">
        <a routerLink="/gerente/flota" routerLinkActive ariaCurrentWhenActive="page" [routerLinkActiveOptions]="{ exact: true }">Buques</a>
        <a routerLink="/gerente/flota/mantenimientos" routerLinkActive ariaCurrentWhenActive="page">Mantenimientos</a>
      </nav>
    </header>
    <div class="section" data-web-view><router-outlet /></div>
  `,
  // Altura reservada: al cambiar de pestaña la página no se encoge mientras llegan los datos.
  styles: '.section { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; min-height: 100dvh; }',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
})
export class GerenteFlotaPage {}
