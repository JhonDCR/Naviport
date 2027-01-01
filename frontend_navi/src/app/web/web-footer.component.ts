import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NaviportLogoComponent } from './shared/ui/naviport-logo.component';

/** Pie de las páginas públicas: marca y enlaces agrupados por lo que busca quien llega. */
@Component({
  selector: 'app-web-footer',
  imports: [NaviportLogoComponent, RouterLink],
  template: `
    <footer class="site-footer">
      <div class="site-footer-inner">
        <div class="footer-about">
          <a class="footer-brand" routerLink="/servicios" aria-label="NaviPort OceanTrack, inicio"><app-naviport-logo /></a>
          <p>Importaciones marítimas desde Shanghái y Miami hasta Guayaquil. Proyecto académico de la Universidad Técnica de Machala.</p>
        </div>
        @for (grupo of grupos; track grupo.titulo) {
          <nav [attr.aria-label]="grupo.titulo">
            <strong>{{ grupo.titulo }}</strong>
            @for (enlace of grupo.enlaces; track enlace.ruta) { <a [routerLink]="enlace.ruta">{{ enlace.texto }}</a> }
          </nav>
        }
      </div>
    </footer>
  `,
  styles: `
    :host { display: block; }
    .site-footer { border-top: 1px solid var(--web-line); color: var(--navi-text-secundario); font-size: var(--web-small); }
    .site-footer-inner {
      display: grid;
      grid-template-columns: minmax(0, 1.8fr) repeat(3, minmax(0, 1fr));
      gap: 28px clamp(20px, 4vw, 56px);
      width: var(--web-width);
      margin-inline: auto;
      padding-block: clamp(32px, 4vw, 52px);
    }
    p { max-width: 38ch; margin: 14px 0 0; line-height: 1.6; }
    nav { display: grid; align-content: start; gap: 4px; }
    nav strong { margin-bottom: 6px; color: var(--navi-text-principal); }
    nav a { padding-block: 5px; text-decoration: none; }
    nav a:hover { text-decoration: underline; }
    a { color: inherit; text-underline-offset: 3px; transition: color 120ms ease-out; }
    a:hover { color: var(--web-link); }
    a:focus-visible { outline: var(--web-focus); outline-offset: 3px; }
    .footer-brand { --logo-height: 36px; display: inline-flex; text-decoration: none; }
    @media (max-width: 860px) { .site-footer-inner { grid-template-columns: repeat(2, minmax(0, 1fr)); } .footer-about { grid-column: 1 / -1; } }
    @media (prefers-reduced-motion: reduce) { a { transition: none; } }
  `,
})
export class WebFooterComponent {
  readonly grupos = [
    { titulo: 'Tu envío', enlaces: [{ texto: 'Rutas y llegada', ruta: '/rutas-maritimas' }, { texto: 'Seguimiento', ruta: '/seguimiento-maritimo' }, { texto: 'Operación de flota', ruta: '/operacion-de-flota' }] },
    { titulo: 'Tu carga', enlaces: [{ texto: 'Contenedores', ruta: '/contenedores' }, { texto: 'Preparar la carga', ruta: '/preparar-embarque' }] },
    { titulo: 'Tus derechos', enlaces: [{ texto: 'Privacidad', ruta: '/privacidad' }, { texto: 'Términos', ruta: '/terminos' }, { texto: 'Seguridad', ruta: '/seguridad' }] },
  ];
}
