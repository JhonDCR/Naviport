import { Component, DestroyRef, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { filter } from 'rxjs';
import { GerenteAlertNotificationComponent, INCIDENT_SUMMARY_ROUTE } from './alertas/gerente-alert-notification.component';

@Component({
  selector: 'app-gerente-shell',
  templateUrl: './gerente-shell.component.html',
  styleUrl: './gerente-shell.component.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [GerenteAlertNotificationComponent, IonContent, IonIcon, RouterLink, RouterLinkActive, RouterOutlet],
})
export class GerenteShellComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly navItems = [
    { label: 'Mis paneles', icon: 'grid-outline', route: '/gerente/dashboard' },
    { label: 'Resumen operativo', icon: 'home-outline', route: '/gerente/resumen-operativo' },
    { label: 'Flota', icon: 'boat-outline', route: '/gerente/flota' },
    { label: 'Alertas', icon: 'notifications-outline', route: '/gerente/alertas' },
    { label: 'Reportes', icon: 'stats-chart-outline', route: '/gerente/reportes' },
  ];
  readonly currentUrl = signal(this.router.url);
  readonly showAlertNotification = computed(() =>
    this.currentUrl().split(/[?#]/u, 1)[0] !== INCIDENT_SUMMARY_ROUTE,
  );

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => this.currentUrl.set(event.urlAfterRedirects));
  }
}
