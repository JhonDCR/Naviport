import { DecimalPipe } from '@angular/common';
import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonBadge,
  IonIcon,
  IonModal,
  IonToast,
} from '@ionic/angular';
import { MobileHeaderComponent } from '../../../shared/components/mobile-header/mobile-header.component';
import {
  MobileNotificationItem,
  MobileShipment,
} from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { saludoPorHora } from '../../../core/saludo';
import { fechaYHora } from '../../../shared/fecha-corta.pipe';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import { Refrescable } from '../../refresco-de-pagina';

interface ClientSummary {
  totalContenedores: number;
  proximoArriboDias: number;
  cargaDestacada: ApiShipment | null;
}

@Component({
  selector: 'app-inicio-cliente',
  templateUrl: './inicio-cliente.page.html',
  styleUrls: ['./inicio-cliente.page.scss'],
  imports: [AyudaComponent, 
    DecimalPipe,
    IonBadge,
    IonIcon,
    IonModal,
    IonToast,
    MobileHeaderComponent,
  ],
})
export class InicioClientePage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadDashboard();
  }

  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  /** Saludo de la cabecera según la hora («Buenas tardes»); el nombre de la empresa va debajo. */
  readonly saludo = saludoPorHora();
  readonly clientName = signal(this.api.getMobileUser()?.nombre?.trim() || 'Cliente');
  readonly clientAvatarLetter = computed(
    () => this.clientName().trim().charAt(0).toUpperCase() || 'C',
  );
  readonly primaryShipment = signal<MobileShipment | null>(null);
  readonly notifications = signal<MobileNotificationItem[]>([]);
  readonly notificationsOpen = signal(false);
  readonly loading = signal(true);
  readonly apiConnected = signal(false);
  readonly apiStatusMessage = signal('');
  readonly toastMessage = signal<string | null>(null);
  readonly hasShipmentData = computed(() => this.primaryShipment() !== null);
  readonly nextArrivalDays = signal(0);
  readonly activeShipments = signal<MobileShipment[]>([]);
  /** Envíos en curso con retraso: el mismo conteo que la web muestra en «Con retraso». */
  readonly delayedCount = computed(() => this.activeShipments().filter((item) => item.status === 'RETRASADO').length);
  /** Envíos activos distintos del destacado, para no repetirlo en la lista. */
  readonly otherShipments = computed(() => {
    const featuredId = this.primaryShipment()?.id;
    return this.activeShipments().filter((item) => item.id !== featuredId).slice(0, 3);
  });
  /** La llegada prevista del destacado ya pasó y aún no hay una nueva fecha. */
  readonly arrivalPending = computed(
    () => !!this.primaryShipment()?.arrivalOverdue && this.nextArrivalDays() === 0,
  );
  readonly arrivalKpi = computed(() => {
    const days = this.nextArrivalDays();
    if (this.arrivalPending()) return 'Por confirmar';
    if (days === 0) return 'Hoy';
    return `${days} ${days === 1 ? 'día' : 'días'}`;
  });
  readonly quickActions = [
    { icon: 'pricetag-outline', label: 'Cotizar flete', hint: 'Pide un precio', route: '/cliente/cotizaciones', tone: 'blue' },
    { icon: 'headset-outline', label: 'Soporte', hint: 'Escríbenos', route: '/cliente/perfil?soporte=1', tone: 'navy' },
  ];

  constructor() {
    void this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.loading.set(true);
    try {
      const storedName = this.api.getMobileUser()?.nombre?.trim();
      if (storedName) this.clientName.set(storedName);
      const [summary, shipments, notifications, profile] = await Promise.all([
        this.api.get<ClientSummary>('/cargas/resumen-cliente'),
        this.api.get<ApiShipment[]>('/cargas/mis-cargas'),
        this.api.get<unknown[]>('/cargas/notificaciones'),
        this.api.get<{ nombre?: string; detallesPerfil?: { empresa?: string } }>('/auth/perfil').catch(() => null),
      ]);
      const mappedShipments = shipments.map((shipment) => mapApiShipment(shipment));
      const featured = summary.cargaDestacada
        ? mapApiShipment(summary.cargaDestacada)
        : mappedShipments[0] ?? null;

      if (profile) {
        const displayName = profile.detallesPerfil?.empresa?.trim() || profile.nombre?.trim();
        if (displayName) this.clientName.set(displayName);
      }
      this.apiConnected.set(true);
      this.apiStatusMessage.set('');
      this.activeShipments.set(mappedShipments.filter((item) => item.status !== 'ENTREGADO'));
      this.nextArrivalDays.set(summary.proximoArriboDias ?? 0);
      this.primaryShipment.set(featured);
      if (Array.isArray(notifications)) {
        this.notifications.set(
          notifications.map((value, index): MobileNotificationItem => {
            const item = value as Record<string, unknown>;
            const type = String(item['tipo'] ?? '');
            const tone =
              type.includes('retraso') || type.includes('alerta')
                ? 'warning'
                : type.includes('entregado')
                  ? 'success'
                  : 'info';
            return {
              id: String(item['id'] ?? `notif-${index}`),
              title: String(item['titulo'] ?? item['title'] ?? 'Actualización de carga'),
              detail: String(item['mensaje'] ?? item['detail'] ?? 'Nueva información disponible.'),
              time: this.formatNotificationTime(item['fecha'] ?? item['tiempo'] ?? item['time']),
              unread: item['leida'] === false || item['unread'] === true,
              tone,
            };
          }),
        );
      }
    } catch (error) {
      this.apiConnected.set(false);
      this.primaryShipment.set(null);
      this.activeShipments.set([]);
      this.nextArrivalDays.set(0);
      this.apiStatusMessage.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión no está activa. Inicia sesión para ver tus datos.'
          : 'No se pudieron cargar los datos del servidor.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  readonly hasUnreadNotifications = computed(() =>
    this.notifications().some((item) => item.unread),
  );

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id], {
      state: { returnUrl: this.router.url },
    });
  }

  openNotifications(): void {
    this.notificationsOpen.set(true);
  }

  closeNotifications(): void {
    this.notificationsOpen.set(false);
  }

  async markNotificationRead(notification: MobileNotificationItem): Promise<void> {
    if (!notification.unread) return;
    const previous = this.notifications();
    this.notifications.update((items) =>
      items.map((item) => (item.id === notification.id ? { ...item, unread: false } : item)),
    );
    try {
      await this.api.patch(
        `/cargas/notificaciones/${encodeURIComponent(notification.id)}/leer`,
        {},
      );
    } catch (error) {
      this.notifications.set(previous);
      this.toastMessage.set(
        error instanceof Error
          ? `No se pudo marcar como leída: ${error.message}`
          : 'No se pudo marcar la notificación como leída.',
      );
    }
  }

  async markAllRead(): Promise<void> {
    const previous = this.notifications();
    this.notifications.update((items) => items.map((item) => ({ ...item, unread: false })));
    try {
      await this.api.patch('/cargas/notificaciones/leer-todas', {});
    } catch (error) {
      this.notifications.set(previous);
      this.toastMessage.set(
        error instanceof Error
          ? `No se pudieron marcar como leídas: ${error.message}`
          : 'No se pudieron marcar como leídas.',
      );
    }
  }

  private formatNotificationTime(value: unknown): string {
    if (typeof value !== 'string' && !(value instanceof Date)) return 'Reciente';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'Reciente'
      : fechaYHora(date);
  }

  navigate(route: string): void {
    void this.router.navigateByUrl(route);
  }

  navigateQuickAction(action: { label: string; route: string }): void {
    this.navigate(action.route);
  }

  statusBadgeClass(status: MobileShipment['status']): string {
    return SHIPMENT_STATUS_INFO[status].badge;
  }

  statusLabel(status: MobileShipment['status']): string {
    return SHIPMENT_STATUS_INFO[status].label;
  }
}
