import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Pie de las páginas públicas: marca, enlaces a las guías y, si la página la usa, el crédito de la fotografía. */
@Component({
  selector: 'app-web-footer',
  imports: [RouterLink],
  template: `
    <footer class="site-footer">
      <div class="site-footer-inner">
        <a class="footer-brand" routerLink="/servicios">NaviPort · OceanTrack</a>
        <nav class="footer-links" aria-label="Enlaces del pie de página">
          <a routerLink="/rutas-maritimas">Rutas</a>
          <a routerLink="/seguimiento-maritimo">Seguimiento</a>
          <a routerLink="/contenedores">Contenedores</a>
          <a routerLink="/preparar-embarque">Preparar la carga</a>
          <a routerLink="/privacidad">Privacidad</a>
        </nav>
        @if (photoCredit()) {
          <a class="credit" href="https://unsplash.com/photos/an-aerial-view-of-a-cargo-ship-in-the-ocean-0A7YwYhZhWw">Fotografía de Bent Van Aeken</a>
        }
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
    .footer-brand { color: var(--navi-text-principal); font-weight: 600; text-decoration: none; }
    .footer-links { display: flex; flex-wrap: wrap; gap: 8px 20px; }
    .credit { font-size: var(--web-label); }
    @media (prefers-reduced-motion: reduce) { a { transition: none; } }
  `,
})
export class WebFooterComponent {
  readonly photoCredit = input(false);
}
