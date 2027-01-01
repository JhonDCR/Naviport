import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { notificationsOutline } from 'ionicons/icons';
import { AvisosPendientes } from '../avisos-pendientes.service';
import { destinoDeAviso, haceCuanto, iconoDeAviso, tituloDeAviso, tonoDeAviso, type Aviso } from './aviso';

const aLaVista = 6;

/** Campana de la cabecera: cuántos avisos hay sin leer y los últimos, sin salir de la pantalla. */
@Component({
  selector: 'app-campana',
  imports: [IonIcon, RouterLink],
  template: `
    <button #boton type="button" class="portal-tool" title="Avisos" aria-haspopup="dialog" [attr.aria-expanded]="abierta()"
      [attr.aria-label]="store.count() ? 'Avisos, ' + store.count() + ' sin leer' : 'Avisos'" popovertarget="lista-avisos">
      <ion-icon [icon]="icon" aria-hidden="true" />
      @if (store.count(); as count) { <span class="cuenta" aria-hidden="true">{{ count > 9 ? '9+' : count }}</span> }
    </button>
    <div #lista popover id="lista-avisos" role="dialog" aria-label="Últimos avisos" (beforetoggle)="colocar()" (toggle)="abierta.set(lista.matches(':popover-open'))">
      <header>
        <strong>Avisos</strong>
        @if (store.count()) { <button type="button" (click)="store.leerTodos()">Marcar todo como leído</button> }
      </header>
      @if (store.error()) { <p class="error" role="alert">{{ store.error() }}</p> }
      <ul>
        @for (aviso of ultimos(); track aviso.id) {
          <li>
            <button type="button" class="aviso" [class.nuevo]="!aviso.leida" (click)="abrir(aviso)">
              <ion-icon [icon]="icono(aviso)" [attr.data-tone]="tono(aviso)" aria-hidden="true" />
              <span><strong>{{ titulo(aviso) }}</strong><small>{{ aviso.mensaje }}</small><small>{{ cuando(aviso.fecha) }}</small></span>
              @if (!aviso.leida) { <i aria-label="Sin leer"></i> }
            </button>
          </li>
        } @empty {
          <li class="vacio">{{ store.avisos() ? 'Todavía no tienes avisos.' : 'Buscando avisos…' }}</li>
        }
      </ul>
      <a routerLink="/portal-cliente/notificaciones" (click)="lista.hidePopover()">Ver todos los avisos</a>
    </div>
  `,
  styles: `
    :host { display: contents; }
    .cuenta {
      position: absolute; top: 3px; right: 1px; display: grid; place-items: center; min-width: 18px; height: 18px; padding-inline: 4px; border: 2px solid var(--navi-surface-card);
      border-radius: 99px; background: #c22f3d; color: #fff; font-size: .62rem; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; box-sizing: border-box;
    }
    [popover] {
      position: fixed; inset: 60px var(--derecha, 16px) auto auto; width: min(400px, calc(100vw - 24px)); max-height: min(620px, calc(100dvh - 84px)); margin: 0; padding: 0; overflow: hidden;
      border: 1px solid var(--web-line); border-radius: 14px; background: var(--navi-surface-card); color: var(--g-ink); box-shadow: var(--web-overlay-shadow);
    }
    [popover]:popover-open { display: flex; flex-direction: column; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px 10px; }
    header strong { font-size: 1rem; }
    header button { padding: 4px 0; border: 0; background: none; color: var(--web-link); font: inherit; font-size: .82rem; font-weight: 600; cursor: pointer; }
    header button:hover { text-decoration: underline; }
    .error { padding: 0 18px 8px; color: var(--web-status-danger); font-size: .84rem; }
    ul { flex: 1 1 auto; min-height: 0; overflow: hidden auto; scrollbar-width: thin; }
    .aviso { display: grid; grid-template-columns: auto minmax(0, 1fr) 9px; gap: 12px; width: 100%; padding: 12px 18px; border: 0; background: none; color: inherit; font: inherit; text-align: start; cursor: pointer; }
    .aviso:hover { background: color-mix(in srgb, var(--web-link) 7%, transparent); }
    .aviso:focus-visible { outline-offset: -3px; }
    .aviso ion-icon { padding: 8px; border-radius: 50%; background: var(--navi-bg-app); color: var(--g-muted); font-size: 1.05rem; }
    .nuevo ion-icon[data-tone='danger'] { background: var(--web-status-danger-bg); color: var(--web-status-danger); }
    .nuevo ion-icon[data-tone='success'] { background: var(--web-status-success-bg); color: var(--web-status-success); }
    .nuevo ion-icon[data-tone='info'] { background: var(--web-status-info-bg); color: var(--web-status-info); }
    .aviso span { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .aviso strong { font-size: .88rem; font-weight: 500; }
    .aviso strong::first-letter { text-transform: uppercase; }
    .nuevo strong { font-weight: 650; }
    small { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; color: var(--g-muted); font-size: .8rem; line-height: 1.45; }
    i { align-self: center; width: 9px; height: 9px; border-radius: 50%; background: var(--web-link); }
    .vacio { padding: 18px; color: var(--g-muted); font-size: .88rem; }
    a { flex: none; padding: 13px 18px; border-top: 1px solid var(--web-line); font-size: .86rem; font-weight: 600; text-align: center; text-decoration: none; }
    a:hover { background: color-mix(in srgb, var(--web-link) 7%, transparent); }
  `,
})
export class CampanaComponent {
  private readonly router = inject(Router);
  private readonly boton = viewChild.required<ElementRef<HTMLElement>>('boton');
  private readonly lista = viewChild.required<ElementRef<HTMLElement>>('lista');
  readonly store = inject(AvisosPendientes);
  readonly icon = notificationsOutline;
  readonly icono = iconoDeAviso;
  readonly titulo = tituloDeAviso;
  readonly tono = tonoDeAviso;
  readonly cuando = haceCuanto;
  readonly abierta = signal(false);
  readonly ultimos = computed(() => this.store.avisos()?.slice(0, aLaVista) ?? []);

  /** Bajo la campana y sin salirse por la izquierda en el teléfono. */
  colocar(): void {
    const ancho = document.documentElement.clientWidth;
    const { right } = this.boton().nativeElement.getBoundingClientRect();
    const derecha = Math.min(ancho - right, ancho - Math.min(400, ancho - 24) - 12);
    this.lista().nativeElement.style.setProperty('--derecha', `${Math.max(12, derecha)}px`);
    if (!this.abierta()) void this.store.load();
  }

  abrir(aviso: Aviso): void {
    this.lista().nativeElement.hidePopover();
    void this.store.leer(aviso);
    const destino = destinoDeAviso(aviso);
    void this.router.navigate(destino?.ruta ?? ['/portal-cliente/notificaciones'], { queryParams: destino?.consulta });
  }
}
