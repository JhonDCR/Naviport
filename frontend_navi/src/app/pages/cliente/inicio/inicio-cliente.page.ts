import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonIcon,
  IonModal,
  IonProgressBar,
} from '@ionic/angular';
import { MobileHeaderComponent } from '../../../shared/components/mobile-header/mobile-header.component';
import {
  CLIENT_NOTIFICATIONS_MOCK,
  CLIENT_SHIPMENTS_MOCK,
  NotificationItemMock,
} from '../../../shared/mock-data';
import { NaviportApiService } from '../../../core/naviport-api.service';

@Component({
  selector: 'app-inicio-cliente',
  templateUrl: './inicio-cliente.page.html',
  styleUrls: ['./inicio-cliente.page.scss'],
  imports: [
    IonCard,
    IonCardContent,
    IonBadge,
    IonProgressBar,
    IonIcon,
    IonModal,
    IonButton,
    MobileHeaderComponent,
  ],
})
export class InicioClientePage {
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly primaryShipment = signal(CLIENT_SHIPMENTS_MOCK[0]);
  readonly notifications = signal(CLIENT_NOTIFICATIONS_MOCK);
  readonly notificationsOpen = signal(false);
  readonly loading = signal(false);
  readonly apiConnected = signal(false);
  readonly activeShipments = signal(CLIENT_SHIPMENTS_MOCK.filter((item) => item.status !== 'ENTREGADO'));
  readonly quickActions = [
    { icon: 'map-outline', label: 'Seguimiento', route: '/cliente/seguimiento', tone: 'blue' },
    { icon: 'document-text-outline', label: 'Documentos', route: '/cliente/seguimiento', tone: 'amber' },
    { icon: 'headset-outline', label: 'Soporte', route: '/cliente/perfil', tone: 'navy' },
  ];

  constructor() {
    void this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.loading.set(true);
    try {
      const [summary, shipments, notifications] = await Promise.all([
        this.api.get<{ cargaDestacada?: unknown }>('/cargas/resumen-cliente'),
        this.api.get<unknown[]>('/cargas/mis-cargas'),
        this.api.get<unknown[]>('/cargas/notificaciones'),
      ]);
      this.apiConnected.set(true);
      if (Array.isArray(notifications) && notifications.length) {
        this.notifications.set(
          notifications.map((value, index): NotificationItemMock => {
            const item = value as Record<string, unknown>;
            const tone =
              item['tipo'] === 'alerta'
                ? 'warning'
                : item['tipo'] === 'entregado'
                  ? 'success'
                  : 'info';
            return {
              id: String(item['id'] ?? `notif-${index}`),
              title: String(item['titulo'] ?? item['title'] ?? 'Actualización de carga'),
              detail: String(item['mensaje'] ?? item['detail'] ?? 'Nueva información disponible.'),
              time: String(item['tiempo'] ?? item['time'] ?? 'Reciente'),
              unread: item['leida'] === false || item['unread'] === true,
              tone,
            };
          }),
        );
      }
      void summary;
      void shipments;
    } catch {
      this.apiConnected.set(false);
    } finally {
      this.loading.set(false);
    }
  }

  readonly hasUnreadNotifications = computed(() =>
    this.notifications().some((item) => item.unread),
  );

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id]);
  }

  openNotifications(): void {
    this.notificationsOpen.set(true);
  }

  closeNotifications(): void {
    this.notificationsOpen.set(false);
  }

  async markAllRead(): Promise<void> {
    this.notifications.update((items) => items.map((item) => ({ ...item, unread: false })));
    try {
      await this.api.patch('/cargas/notificaciones/leer-todas', {});
    } catch {
      // The visual state remains usable without a running backend.
    }
  }

  navigate(route: string): void {
    void this.router.navigateByUrl(route);
  }
}
