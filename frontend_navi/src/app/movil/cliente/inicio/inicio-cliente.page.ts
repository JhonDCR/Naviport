import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonIcon,
  IonModal,
  IonToast,
} from '@ionic/angular';
import {
  AlertaCliente,
  MobileShipment,
} from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import { alertasPorDia, cuentaCorta } from '../alertas';
import { ESTADO_CLASE, shipmentSummary } from '../envio-textos';
import { datosDeEnvio, flotaPorEstado, rutaDeEnvio, titularEnvio } from '../panel-envio';
import { miles } from '../../llegada';
import { EtapasComponent } from '../../piezas/etapas.component';
import { FilaRutaComponent } from '../piezas/fila-ruta.component';
import { RutaMapaComponent } from '../detalle-pedido/ruta-mapa.component';
import { rutaDeReferencia } from '../../../shared/geo/rutas-maritimas';
import { codigoVisible, SinDemoPipe } from '../../demo.pipe';
import { Refrescable } from '../../refresco-de-pagina';

interface ClientSummary {
  totalContenedores: number;
  completados: number;
  proximoArriboDias: number;
  cargaDestacada: ApiShipment | null;
}

@Component({
  selector: 'app-inicio-cliente',
  templateUrl: './inicio-cliente.page.html',
  styleUrls: ['./inicio-cliente.page.scss'],
  imports: [AyudaComponent,
    IonIcon,
    IonModal,
    IonToast,
    SinDemoPipe,
    EtapasComponent,
    FilaRutaComponent,
    RutaMapaComponent,
  ],
})
export class InicioClientePage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadDashboard();
  }

  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(NaviportApiService);

  readonly clientName = signal(this.api.getMobileUser()?.nombre?.trim() || 'Cliente');
  readonly estadoClase = ESTADO_CLASE;
  readonly titularEnvio = titularEnvio;
  readonly rutaDeEnvio = rutaDeEnvio;
  readonly datosDeEnvio = datosDeEnvio;
  readonly codigoVisible = codigoVisible;
  readonly miles = miles;
  readonly shipmentSummary = shipmentSummary;
  readonly primaryShipment = signal<MobileShipment | null>(null);
  readonly notifications = signal<AlertaCliente[]>([]);
  readonly notificationsOpen = signal(false);
  readonly loading = signal(true);
  readonly apiConnected = signal(false);
  readonly apiStatusMessage = signal('');
  readonly toastMessage = signal<string | null>(null);
  readonly activeShipments = signal<MobileShipment[]>([]);
  readonly flota = computed(() => flotaPorEstado(this.activeShipments()));
  readonly entregados = signal(0);
  readonly mapaCaido = signal(false);
  /** Recorrido para el mapa: hace falta una ruta conocida y la última posición reportada. */
  readonly ruta = computed(() => {
    const envio = this.primaryShipment();
    return envio?.position && !this.mapaCaido() ? rutaDeReferencia(envio.originCity, envio.destinationCity)?.puntos ?? null : null;
  });
  /** Las etapas y los contenedores solo se animan la primera vez que se abre Inicio. */
  readonly estreno = !InicioClientePage.visto;
  private static visto = false;
  /** Envíos activos distintos del destacado, para no repetirlo en la lista. */
  readonly otherShipments = computed(() => {
    const featuredId = this.primaryShipment()?.id;
    return this.activeShipments().filter((item) => item.id !== featuredId).slice(0, 3);
  });

  constructor() {
    // «Alertas» del menú lateral abre aquí la misma hoja que la campana.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      if (params.has('alertas')) this.notificationsOpen.set(true);
    });
    InicioClientePage.visto = true;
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
      this.mapaCaido.set(false);
      this.primaryShipment.set(featured);
      this.entregados.set(summary.completados ?? 0);
      if (Array.isArray(notifications)) {
        this.notifications.set(
          notifications.map((value, index): AlertaCliente => {
            const item = value as Record<string, unknown>;
            return {
              id: String(item['id'] ?? `notif-${index}`),
              title: String(item['titulo'] ?? item['title'] ?? 'Actualización de carga'),
              detail: String(item['mensaje'] ?? item['detail'] ?? 'Nueva información disponible.'),
              date: this.notificationDate(item['fecha'] ?? item['tiempo'] ?? item['time']),
              unread: item['leida'] === false || item['unread'] === true,
            };
          }),
        );
      }
    } catch (error) {
      this.apiConnected.set(false);
      this.primaryShipment.set(null);
      this.activeShipments.set([]);
      this.apiStatusMessage.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión no está activa. Inicia sesión para ver tus datos.'
          : 'No se pudieron cargar los datos del servidor.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  readonly unreadCount = computed(() => this.notifications().filter((item) => item.unread).length);
  readonly cuentaCorta = cuentaCorta;
  readonly alertas = computed(() => alertasPorDia(this.notifications()));
  /** Fila de alertas repetidas que está desplegada. */
  readonly filaAbierta = signal<string | null>(null);

  alternarFila(id: string): void {
    this.filaAbierta.update((abierta) => (abierta === id ? null : id));
  }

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
    // Sin el parámetro, recargar no la reabre y el menú puede volver a pedirla.
    if (this.route.snapshot.queryParamMap.has('alertas')) void this.router.navigate([], { relativeTo: this.route, replaceUrl: true });
  }

  async markNotificationRead(notification: AlertaCliente): Promise<void> {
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

  private notificationDate(value: unknown): Date | null {
    if (typeof value !== 'string' && !(value instanceof Date)) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  navigate(route: string): void {
    void this.router.navigateByUrl(route);
  }

  statusLabel(status: MobileShipment['status']): string {
    return SHIPMENT_STATUS_INFO[status].label;
  }
}
