import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NaviportLogoComponent } from './shared/ui/naviport-logo.component';

/** Pie de las páginas públicas: marca y enlaces a las guías. */
@Component({
  selector: 'app-web-footer',
  imports: [NaviportLogoComponent, RouterLink],
  template: `
    <footer class="site-footer">
      <div class="site-footer-inner">
        <a class="footer-brand" routerLink="/servicios" aria-label="NaviPort OceanTrack, inicio"><app-naviport-logo /></a>
        <nav class="footer-links" aria-label="Enlaces del pie de página">
          <a routerLink="/rutas-maritimas">Rutas</a>
          <a routerLink="/seguimiento-maritimo">Seguimiento</a>
          <a routerLink="/contenedores">Contenedores</a>
          <a routerLink="/preparar-embarque">Preparar la carga</a>
          <a routerLink="/privacidad">Privacidad</a>
          <a routerLink="/terminos">Términos</a>
          <a routerLink="/seguridad">Seguridad</a>
        </nav>
      </div>
    </footer>
  `,
  styles: `
    :host { display: block; }
    .site-footer { border-top: 1px solid var(--web-line); color: var(--navi-text-secundario); font-size: var(--web-small); }
    .site-footer-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      width: var(--web-width);
      margin-inline: auto;
      padding-block: 24px;
    }
    a { color: inherit; text-underline-offset: 3px; transition: color 120ms ease-out; }
    a:hover { color: var(--web-link); }
    a:focus-visible { outline: var(--web-focus); outline-offset: 3px; }
    .footer-brand { --logo-height: 36px; display: inline-flex; text-decoration: none; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 8px 20px; }
    @media (prefers-reduced-motion: reduce) { a { transition: none; } }
  `,
})
export class WebFooterComponent {}
