import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { boatOutline, compassOutline, documentTextOutline, gridOutline, listOutline, locationOutline, peopleOutline, personCircleOutline, statsChartOutline } from 'ionicons/icons';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent, type WebNavItem } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { adminOverviewPath, adminReportsQuery } from './admin-navigation';

const builder = '/admin/constructor-paneles';
const fleetItem = { label: 'Directorio de buques', icon: boatOutline, path: '/admin/buques' };

@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  imports: [IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
  styles: `.workspace-scroll { --background: var(--g-bg); }`,
})
export class AdminShellComponent {
  private readonly router = inject(Router);
  readonly navItems: readonly WebNavItem[] = [
    { label: 'Vista general', icon: compassOutline, path: adminOverviewPath, queryMatch: 'exact' },
    { label: 'Reportes', icon: statsChartOutline, path: adminOverviewPath, query: adminReportsQuery, queryMatch: 'subset' },
    fleetItem,
    { label: 'Puertos', icon: locationOutline, path: '/admin/puertos' },
    { label: 'Viajes', icon: compassOutline, path: '/admin/viajes' },
    { label: 'Usuarios y roles', icon: peopleOutline, path: '/admin/usuarios' },
    { label: 'Cotizaciones', icon: documentTextOutline, path: '/admin/cotizaciones' },
    { label: 'Auditoría', icon: listOutline, path: '/admin/auditoria' },
    { label: 'Constructor de paneles', icon: gridOutline, path: builder },
    { label: 'Mi perfil', icon: personCircleOutline, path: '/admin/perfil' },
  ];
  readonly activeItem = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    return this.navItems.find((item) => item.path === url.split(/[?#]/u, 1)[0]) ?? fleetItem;
  });
  readonly hasPageHeading = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl ?? this.router.parseUrl(this.router.url);
    const path = this.activeItem().path;
    return path === builder || (path === adminOverviewPath && url.queryParamMap.get('vista') === adminReportsQuery.vista);
  });
}
