import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { ChatSoporteComponent } from '../shared/soporte/chat-soporte.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { AlertasStore } from './alertas/alertas.store';
import { GerenteAlertNotificationComponent } from './alertas/gerente-alert-notification.component';
import { gerenteAlerts, gerenteHome, gerenteNavItems, gerenteProfile } from './gerente-navigation';

@Component({
  selector: 'app-gerente-shell',
  templateUrl: './gerente-shell.component.html',
  styleUrl: './gerente-shell.component.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [ChatSoporteComponent, GerenteAlertNotificationComponent, IonContent, RouterOutlet, WebActivityComponent, WebSidebarComponent],
  hostDirectives: [WebThemeHost],
})
export class GerenteShellComponent {
  private readonly alerts = inject(AlertasStore);
  private readonly router = inject(Router);
  /** Un tablero abierto contrae el menú para tener más espacio. */
  readonly viewingBoard = computed(() => /^\/gerente\/tableros\?(?:.*&)?tablero=/.test(this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? ''));
  readonly home = gerenteHome;
  readonly profile = gerenteProfile;
  readonly navItems = computed(() => {
    const badge = this.alerts.open().length;
    return gerenteNavItems.map(item => item.path === gerenteAlerts ? { ...item, badge } : item);
  });
}
