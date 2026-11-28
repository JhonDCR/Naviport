import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { boatOutline, compassOutline, gridOutline, locationOutline, peopleOutline, statsChartOutline } from 'ionicons/icons';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';

const builder = '/admin/constructor-paneles';

@Component({
  selector: 'app-admin-shell',
  templateUrl: './admin-shell.component.html',
  imports: [IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
  styles: `.workspace-scroll { --background: var(--g-bg); }`,
})
export class AdminShellComponent {
  private readonly router = inject(Router);
  readonly navItems = [
    { label: 'Vista general', icon: statsChartOutline, path: '/admin/overview' },
    { label: 'Directorio de buques', icon: boatOutline, path: '/admin/buques' },
    { label: 'Puertos', icon: locationOutline, path: '/admin/puertos' },
    { label: 'Viajes', icon: compassOutline, path: '/admin/viajes' },
    { label: 'Usuarios y roles', icon: peopleOutline, path: '/admin/usuarios' },
    { label: 'Constructor de paneles', icon: gridOutline, path: builder },
  ];
  readonly activeItem = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    return this.navItems.find((item) => item.path === url.split(/[?#]/u, 1)[0]) ?? this.navItems[1];
  });
  readonly isBuilder = computed(() => this.activeItem().path === builder);
}
