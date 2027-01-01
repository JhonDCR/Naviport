import { Component, DestroyRef, afterNextRender, computed, inject, viewChild } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { ChatSoporteComponent } from '../shared/soporte/chat-soporte.component';
import { ConfirmarIdentidadComponent } from '../shared/seguridad/confirmar-identidad.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { adminNavItems } from './admin-navigation';
import { adminRoutes } from './admin.routes';

function deepest(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepest(route.firstChild) : route;
}

@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  imports: [ChatSoporteComponent, ConfirmarIdentidadComponent, IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
  styles: `.workspace-scroll { --background: var(--g-bg); }`,
})
export class AdminShellComponent {
  private readonly router = inject(Router);
  private readonly content = viewChild.required(IonContent);
  readonly navItems = adminNavItems;
  /** Ruta activa tras cada navegación; las rutas hijas (p. ej. /admin/tableros/:id) caen en su sección. */
  private readonly current = computed(() => {
    this.router.lastSuccessfulNavigation();
    return deepest(this.router.routerState.snapshot.root);
  });
  /** Un tablero abierto, en lectura o en edición, contrae el menú para dejar todo el ancho al lienzo. */
  readonly editing = computed(() => this.current().data['editing'] === true);
  constructor() {
    // Al cambiar de apartado (no de filtros), la vista nueva empieza arriba en lugar de heredar el desplazamiento.
    let path = this.path();
    const navigation = this.router.events.subscribe(event => {
      if (!(event instanceof NavigationEnd)) return;
      const next = this.path();
      if (next !== path) void this.content().scrollToTop(0);
      path = next;
    });
    inject(DestroyRef).onDestroy(() => navigation.unsubscribe());
    // Con la primera vista lista, se descargan en segundo plano las demás secciones: cambiar de una a otra no espera
    // a la red ni deja la vista anterior congelada.
    afterNextRender(() => {
      const idle = (callback: () => void) => 'requestIdleCallback' in window ? requestIdleCallback(callback) : setTimeout(callback, 600);
      idle(() => { for (const route of adminRoutes) void route.loadComponent?.(); });
    });
  }

  private path(): string {
    return this.router.url.split(/[?#]/u, 1)[0];
  }

  readonly title = computed(() => {
    const route = this.current();
    if (route.data['ownHeading'] === true) return '';
    const path = this.path();
    return this.navItems.find(item => path === item.path || path.startsWith(item.path + '/'))?.label ?? '';
  });
}
