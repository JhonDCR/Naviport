import { Component, computed, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { adminNavItems } from './admin-navigation';

function deepest(route: ActivatedRouteSnapshot): ActivatedRouteSnapshot {
  return route.firstChild ? deepest(route.firstChild) : route;
}

@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  imports: [IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
  styles: `.workspace-scroll { --background: var(--g-bg); }`,
})
export class AdminShellComponent {
  private readonly router = inject(Router);
  readonly navItems = adminNavItems;
  /** Ruta activa tras cada navegación; las rutas hijas (p. ej. /admin/tableros/:id) caen en su sección. */
  private readonly current = computed(() => {
    this.router.lastSuccessfulNavigation();
    return deepest(this.router.routerState.snapshot.root);
  });
  /** El editor de tableros contrae el menú para dejar todo el ancho al lienzo. */
  readonly editing = computed(() => this.current().data['editing'] === true);
  readonly title = computed(() => {
    const route = this.current();
    if (route.data['ownHeading'] === true) return '';
    const path = this.router.url.split(/[?#]/u, 1)[0];
    return this.navItems.find(item => path === item.path || path.startsWith(item.path + '/'))?.label ?? '';
  });
}
