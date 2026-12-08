import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { boatOutline, constructOutline, cubeOutline, gridOutline, headsetOutline, homeOutline, notificationsOutline, personCircleOutline, statsChartOutline, warningOutline } from 'ionicons/icons';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { GerenteAlertNotificationComponent, INCIDENT_SUMMARY_ROUTE } from './alertas/gerente-alert-notification.component';

@Component({
  selector: 'app-gerente-shell',
  templateUrl: './gerente-shell.component.html',
  styleUrl: './gerente-shell.component.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [GerenteAlertNotificationComponent, IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
})
export class GerenteShellComponent {
  private readonly router = inject(Router);
  readonly navItems = [
    { label: 'Mis tableros', icon: gridOutline, path: '/gerente/dashboard' },
    { label: 'Resumen operativo', icon: homeOutline, path: INCIDENT_SUMMARY_ROUTE },
    { label: 'Flota', icon: boatOutline, path: '/gerente/flota' },
    { label: 'Cargas', icon: cubeOutline, path: '/gerente/cargas' },
    { label: 'Mantenimientos', icon: constructOutline, path: '/gerente/mantenimientos' },
    { label: 'Incidentes', icon: warningOutline, path: '/gerente/incidentes' },
    { label: 'Alertas', icon: notificationsOutline, path: '/gerente/alertas' },
    { label: 'Soporte', icon: headsetOutline, path: '/gerente/soporte' },
    { label: 'Reportes', icon: statsChartOutline, path: '/gerente/reportes' },
    { label: 'Mi perfil', icon: personCircleOutline, path: '/gerente/perfil' },
  ];
  readonly showAlertNotification = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    return url.split(/[?#]/u, 1)[0] !== INCIDENT_SUMMARY_ROUTE;
  });
}
