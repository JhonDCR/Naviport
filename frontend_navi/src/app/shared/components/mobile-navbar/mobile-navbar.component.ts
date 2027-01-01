import { Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterLink } from '@angular/router';
import { IonIcon, NavController } from '@ionic/angular';
import { cerrarSesionMovil } from '../../../core/cierre-sesion';
import { ConfirmacionService } from '../../../core/confirmacion.service';
import { NavegacionService } from '../../../core/navegacion';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';

export interface NavbarItem {
  ruta: string;
  etiqueta: string;
  /** Nombre completo en el menú lateral, donde sí hay sitio. */
  titulo?: string;
  icono: string;
}

const ITEMS: Record<'cliente' | 'operador', readonly NavbarItem[]> = {
  cliente: [
    { ruta: '/cliente/inicio', etiqueta: 'Inicio', icono: 'home' },
    { ruta: '/cliente/seguimiento', etiqueta: 'Envíos', icono: 'map' },
    { ruta: '/cliente/cotizaciones', etiqueta: 'Cotizar', titulo: 'Cotizaciones', icono: 'pricetag' },
    { ruta: '/cliente/perfil', etiqueta: 'Perfil', icono: 'person' },
  ],
  operador: [
    { ruta: '/operador/inicio', etiqueta: 'Inicio', icono: 'home' },
    { ruta: '/operador/escaner', etiqueta: 'Escanear', icono: 'scan' },
    { ruta: '/operador/estadisticas', etiqueta: 'Métricas', icono: 'stats-chart' },
    { ruta: '/operador/perfil', etiqueta: 'Perfil', icono: 'person' },
  ],
};

@Component({
  selector: 'app-mobile-navbar',
  templateUrl: './mobile-navbar.component.html',
  styleUrls: ['./mobile-navbar.component.scss'],
  imports: [IonIcon, RouterLink],
})
export class MobileNavbarComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly haptics = inject(HapticsNativeService);

  private readonly api = inject(NaviportApiService);
  private readonly nav = inject(NavController);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly menu = viewChild<ElementRef<HTMLDialogElement>>('menu');

  /** Lo elige la persona en Perfil; cambia al instante y se guarda en el dispositivo. */
  readonly estilo = inject(NavegacionService).estilo;
  readonly nombre = this.api.getMobileUser()?.nombre?.trim() || 'NaviPort';
  readonly mode = input<'cliente' | 'operador'>('cliente');
  readonly currentUrl = signal(this.router.url);
  readonly items = computed(() => ITEMS[this.mode()]);
  readonly indice = computed(() => this.items().findIndex((item) => this.isActive(item.ruta)));
  /** Menú lateral: primero el trabajo y, aparte, lo de la cuenta. */
  readonly secciones = computed(() => {
    const items = this.items();
    return [
      { titulo: this.mode() === 'cliente' ? 'Tu carga' : 'Tu turno', items: items.slice(0, -1) },
      { titulo: 'Tu cuenta', items: items.slice(-1) },
    ];
  });
  /** Alertas sin leer del cliente; se consultan al abrir el menú. */
  readonly sinLeer = signal(0);
  readonly actual = computed(() => this.items().find((item) => this.isActive(item.ruta)));

  constructor() {
    // Botón «atrás» de Android: con el menú abierto lo cierra, antes que las hojas y el historial.
    const atras = (event: Event) => {
      if (!this.menu()?.nativeElement.open) return;
      (event as CustomEvent<{ register: (prioridad: number, accion: () => void) => void }>).detail.register(150, () => this.cerrarMenu());
    };
    document.addEventListener('ionBackButton', atras);
    this.destroyRef.onDestroy(() => document.removeEventListener('ionBackButton', atras));

    // La marca se mueve al tocar, sin esperar a que cargue la pantalla; si la navegación no ocurre, vuelve.
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      if (event instanceof NavigationStart) this.currentUrl.set(event.url);
      else if (event instanceof NavigationEnd) this.currentUrl.set(event.urlAfterRedirects);
      else if (event instanceof NavigationCancel || event instanceof NavigationError) this.currentUrl.set(this.router.url);
    });
  }

  isActive(segment: string): boolean {
    return this.currentUrl().includes(segment);
  }

  abrirMenu(): void {
    this.menu()?.nativeElement.showModal();
    this.tocar();
    if (this.mode() === 'cliente') void this.contarAlertas();
  }

  cerrarMenu(): void {
    this.menu()?.nativeElement.close();
  }

  /** El panel ocupa todo el diálogo: un toque sobre el propio `dialog` es un toque en el fondo. */
  cerrarSiEsFondo(event: MouseEvent): void {
    if (event.target === this.menu()?.nativeElement) this.cerrarMenu();
  }

  /** La misma pregunta y el mismo cierre que en Perfil. */
  async cerrarSesion(): Promise<void> {
    this.cerrarMenu();
    const confirmado = await this.confirmacion.confirmar({
      titulo: '¿Cerrar sesión?',
      detalle: this.mode() === 'cliente' ? 'Tus envíos seguirán disponibles al volver a entrar.' : 'Tendrás que volver a ingresar en este teléfono.',
      seguro: 'Mantener sesión',
      accion: 'Cerrar sesión',
    });
    if (confirmado) await cerrarSesionMovil(this.api, this.nav);
  }

  /** Si la consulta falla, el menú solo deja de mostrar el número. */
  private async contarAlertas(): Promise<void> {
    try {
      const alertas = await this.api.get<Array<{ leida?: boolean }>>('/cargas/notificaciones');
      this.sinLeer.set(Array.isArray(alertas) ? alertas.filter((alerta) => alerta.leida === false).length : 0);
    } catch {
      this.sinLeer.set(0);
    }
  }

  tocar(): void {
    void this.haptics.impactLight();
  }
}
