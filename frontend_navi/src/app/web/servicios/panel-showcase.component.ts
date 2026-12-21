import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { barChartOutline, boatOutline, checkmarkOutline, settingsOutline } from 'ionicons/icons';

interface Panel {
  id: string;
  role: string;
  icon: string;
  address: string;
  image: string;
  alt: string;
  points: string[];
}

/**
 * Capturas actuales de los tres paneles (datos de la base de prueba) dentro de un marco de navegador claro.
 * Las pestañas cambian la vista con un fundido breve; sin animación si el sistema pide movimiento reducido.
 */
@Component({
  selector: 'app-panel-showcase',
  imports: [IonIcon],
  template: `
    <div class="showcase">
      <div class="side">
        <div class="tabs" role="tablist" aria-label="Paneles por rol" aria-orientation="vertical" (keydown)="onKey($event)">
          @for (panel of panels; track panel.id; let i = $index) {
            <button type="button" role="tab" class="tab" [id]="'panel-tab-' + panel.id"
              [attr.aria-selected]="i === index()" [attr.aria-controls]="'panel-view-' + panel.id"
              [attr.tabindex]="i === index() ? 0 : -1" (click)="index.set(i)">
              <ion-icon [icon]="panel.icon" aria-hidden="true" />{{ panel.role }}
            </button>
          }
        </div>
        <ul class="points" role="list" aria-live="polite">
          @for (point of current().points; track point) {
            <li><ion-icon [icon]="icons.check" aria-hidden="true" />{{ point }}</li>
          }
        </ul>
      </div>

      <div class="window">
        <div class="window-bar" aria-hidden="true">
          <span class="dots"><i></i><i></i><i></i></span>
          <span class="address">naviport.app{{ current().address }}</span>
        </div>
        <div class="screens">
          @for (panel of panels; track panel.id; let i = $index) {
            <img [src]="panel.image" [alt]="panel.alt" width="1440" height="900" loading="lazy" decoding="async"
              role="tabpanel" [id]="'panel-view-' + panel.id" [attr.aria-labelledby]="'panel-tab-' + panel.id"
              [class.is-active]="i === index()" [attr.aria-hidden]="i !== index()">
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .showcase { display: grid; grid-template-columns: minmax(260px, .62fr) minmax(0, 1.5fr); gap: clamp(24px, 4vw, 56px); align-items: center; }
    .tabs { display: grid; gap: 4px; padding: 5px; border: 1px solid var(--web-line); border-radius: 12px; background: var(--navi-surface-card); }
    .tab {
      display: flex; align-items: center; gap: 10px;
      min-height: 46px; padding: 8px 14px; border: 0; border-radius: 8px; background: none;
      color: var(--navi-text-secundario); font: inherit; font-size: var(--web-small); font-weight: 650; cursor: pointer;
      transition: background-color 140ms ease-out, color 140ms ease-out;
    }
    .tab:hover { color: var(--navi-text-principal); }
    .tab[aria-selected='true'] { background: var(--navi-surface-card); color: var(--navi-text-principal); box-shadow: inset 0 0 0 1px var(--web-line); }
    .tab:focus-visible { outline: var(--web-focus); outline-offset: 2px; }
    .points { display: grid; gap: 14px; margin: 28px 0 0; padding: 0; list-style: none; }
    .points li { display: flex; gap: 12px; color: var(--navi-text-principal); line-height: 1.45; }
    .points ion-icon { flex: none; margin-top: 2px; padding: 3px; color: var(--navi-text-secundario); font-size: .85rem; }

    .window { overflow: hidden; border: 1px solid var(--web-line); border-radius: 12px; background: var(--navi-surface-card); box-shadow: 0 32px 64px -40px rgb(11 27 46 / 50%); }
    .window-bar { display: flex; align-items: center; gap: 16px; padding: 10px 14px; border-bottom: 1px solid var(--web-line); background: var(--navi-surface-card); }
    .dots { display: flex; gap: 6px; }
    .dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--web-line); }
    .address { flex: 1; max-width: 360px; padding: 4px 12px; border-radius: 6px; background: var(--navi-bg-app); color: var(--navi-text-secundario); font-size: .72rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .screens { display: grid; }
    .screens img { grid-area: 1 / 1; width: 100%; height: auto; opacity: 0; transition: opacity 160ms ease-out; }
    .screens img.is-active { opacity: 1; }

    @media (max-width: 900px) { .showcase { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: reduce) { .tab, .screens img { transition: none; } }
  `,
})
export class PanelShowcaseComponent {
  readonly icons = { check: checkmarkOutline };
  readonly index = signal(0);
  readonly current = computed(() => this.panels[this.index()]);

  readonly panels: readonly Panel[] = [
    { id: 'cliente', role: 'Cliente', icon: boatOutline, address: '/portal-cliente', image: 'assets/web/panel-cliente.webp',
      alt: 'Inicio de Cliente: totales de envíos, envío destacado de Shanghái a Guayaquil, calendario de llegadas y asuntos que requieren atención',
      points: ['Envíos en curso, con retraso y entregados de un vistazo', 'Envío destacado con avance y llegada prevista', 'Calendario de llegadas, novedades y cotizaciones por aceptar'] },
    { id: 'gerencia', role: 'Gerencia', icon: barChartOutline, address: '/gerente/inicio', image: 'assets/web/panel-gerencia.webp',
      alt: 'Inicio de Gerencia con viajes en curso, puntualidad, buques activos, ocupación, asuntos que requieren atención y viajes con atraso',
      points: ['Viajes en curso, puntualidad, buques activos y ocupación', 'Viajes con atraso y asuntos que requieren atención', 'Posición de los buques, estado de los viajes y tableros'] },
    { id: 'administracion', role: 'Administración', icon: settingsOutline, address: '/admin/inicio', image: 'assets/web/panel-administracion.webp',
      alt: 'Inicio de Administración con asuntos que requieren atención, viajes en ruta, programados y retrasados, tableros para Gerencia y llegadas pendientes',
      points: ['Viajes retrasados, cotizaciones y soporte por atender primero', 'Viajes, buques, puertos, cargas y mantenimientos', 'Usuarios, roles y tableros publicados para Gerencia'] },
  ];

  onKey(event: KeyboardEvent): void {
    const step = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    this.index.set((this.index() + step + this.panels.length) % this.panels.length);
    (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')[this.index()]?.focus();
  }
}
