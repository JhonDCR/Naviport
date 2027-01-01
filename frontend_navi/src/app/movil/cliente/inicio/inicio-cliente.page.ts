import { AyudaComponent } from '../../../shared/components/ayuda/ayuda.component';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { AlertaCliente, MobileShipment } from '../../mobile.models';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { PortadaComponent } from '../../../shared/components/portada/portada.component';
import { ApiShipment, SHIPMENT_STATUS_INFO, mapApiShipment } from '../client-shipment.mapper';
import { cuentaCorta, leerAlertas } from '../alertas';
import { shipmentSummary } from '../envio-textos';
import { type CotizacionPendiente, type Tarea, rutaDeEnvio, tareasDelCliente, titularEnvio } from '../panel-envio';
import { fechaBreve } from '../../llegada';
import { CalendarioLlegadasComponent, hayLlegadas } from '../piezas/calendario-llegadas.component';
import { envioFijado } from '../envio-fijado';
import { FilaRutaComponent } from '../piezas/fila-ruta.component';
import { codigoVisible } from '../../demo.pipe';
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
  imports: [AyudaComponent, CalendarioLlegadasComponent, FilaRutaComponent, IonIcon, PortadaComponent],
})
export class InicioClientePage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadDashboard();
  }

  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);

  readonly clientName = signal(this.api.getMobileUser()?.nombre?.trim() || 'Cliente');
  readonly titularEnvio = titularEnvio;
  readonly rutaDeEnvio = rutaDeEnvio;
  readonly codigoVisible = codigoVisible;
  readonly fechaBreve = fechaBreve;
  readonly shipmentSummary = shipmentSummary;
  readonly cuentaCorta = cuentaCorta;
  readonly primaryShipment = signal<MobileShipment | null>(null);
  readonly notifications = signal<AlertaCliente[]>([]);
  readonly loading = signal(true);
  readonly apiConnected = signal(false);
  readonly apiStatusMessage = signal('');
  readonly activeShipments = signal<MobileShipment[]>([]);
  private readonly cotizaciones = signal<CotizacionPendiente[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((item) => item.unread).length);
  /** Lo que espera una respuesta o merece una mirada: cotizaciones por aceptar o pagar y envíos con retraso. */
  readonly pendientes = computed(() => tareasDelCliente(this.cotizaciones(), this.activeShipments(), this.primaryShipment()?.id));
  /** El resto de envíos: ni el destacado ni los que ya salen en «Te toca a ti». */
  readonly otherShipments = computed(() => {
    const vistos = new Set([this.primaryShipment()?.id, ...this.pendientes().map(({ envioId }) => envioId)]);
    return this.activeShipments().filter((item) => !vistos.has(item.id)).slice(0, 3);
  });

  readonly conCalendario = computed(() => hayLlegadas(this.activeShipments()));
  readonly fijado = signal(false);

  constructor() {
    void this.loadDashboard();
  }

  async loadDashboard(): Promise<void> {
    this.loading.set(true);
    try {
      const storedName = this.api.getMobileUser()?.nombre?.trim();
      if (storedName) this.clientName.set(storedName);
      const [summary, shipments, notifications, quotes, profile] = await Promise.all([
        this.api.get<ClientSummary>('/cargas/resumen-cliente'),
        this.api.get<ApiShipment[]>('/cargas/mis-cargas'),
        this.api.get<unknown[]>('/cargas/notificaciones'),
        // Son un complemento: si fallan, Inicio se muestra igual.
        this.api.get<CotizacionPendiente[]>('/cotizaciones/mias').catch(() => []),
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
      // El que el cliente fijó desde su detalle va primero, mientras siga en camino.
      const elegido = mappedShipments.find((item) => item.id === envioFijado() && item.status !== 'ENTREGADO');
      this.fijado.set(!!elegido);
      this.primaryShipment.set(elegido ?? featured);
      this.cotizaciones.set(Array.isArray(quotes) ? quotes : []);
      this.notifications.set(leerAlertas(notifications));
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

  openDetail(id: string): void {
    void this.router.navigate(['/cliente/detalle', id], {
      state: { returnUrl: this.router.url },
    });
  }

  abrirTarea(tarea: Tarea): void {
    if (tarea.envioId) this.openDetail(tarea.envioId);
    else this.navigate('/cliente/cotizaciones');
  }

  navigate(route: string): void {
    void this.router.navigateByUrl(route);
  }

  statusLabel(status: MobileShipment['status']): string {
    return SHIPMENT_STATUS_INFO[status].label;
  }
}
