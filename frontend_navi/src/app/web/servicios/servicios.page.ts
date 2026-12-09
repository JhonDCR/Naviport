import { Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import {
  arrowForward, barChartOutline, boatOutline, checkmarkOutline, chevronDown, clipboardOutline, cubeOutline, locateOutline,
  settingsOutline,
} from 'ionicons/icons';
import { AccesoWebPage } from '../acceso/acceso-web.page';
import type { AccessMode } from '../acceso/acceso-web.page';
import { webRoleHome } from '../acceso/web-role.guard';
import { WebSessionService } from '../acceso/web-session.service';
import { WebHeaderComponent } from '../web-header.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebThemeHost } from '../shared/ui/web-theme';

/**
 * Página de entrada para cualquier visitante: qué es NaviPort, qué hace cada rol y cómo empezar.
 * El acceso y el registro se abren encima (`?acceso=login|registro`) sin salir de la página.
 */
@Component({
  selector: 'app-servicios',
  templateUrl: './servicios.page.html',
  styleUrl: './servicios.page.scss',
  imports: [AccesoWebPage, IonContent, IonIcon, RouterLink, WebHeaderComponent, WebActivityComponent],
  hostDirectives: [WebThemeHost],
})
export class ServiciosPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly session = inject(WebSessionService).session;
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly access = viewChild<AccesoWebPage>('access');
  readonly icons = { arrowForward, check: checkmarkOutline, chevronDown };
  /** Con sesión abierta, la llamada principal lleva directo al área del usuario. */
  readonly home = computed(() => webRoleHome(this.session()?.usuario.rol));

  readonly tasks = [
    { title: 'Compara contenedores', text: 'Abertura de puerta, medidas interiores y volumen de seis equipos, lado a lado.', path: '/contenedores', icon: cubeOutline },
    { title: 'Prepara tu carga', text: 'Qué medidas, pesos y datos del embalaje tener listos antes de reservar.', path: '/preparar-embarque', icon: clipboardOutline },
    { title: 'Entiende el seguimiento', text: 'Cómo leer el estado del viaje, el último movimiento y la llegada estimada.', path: '/seguimiento-maritimo', icon: locateOutline },
  ];

  readonly roles = [
    { name: 'Clientes', icon: boatOutline, summary: 'Sigue tus embarques sin llamar a nadie.',
      points: ['Busca por contenedor, buque o puerto', 'Historial de movimientos y llegada estimada', 'Avisos cuando algo cambia'] },
    { name: 'Gerencia', icon: barChartOutline, summary: 'Decide con los números de la operación.',
      points: ['Puntualidad, toneladas y ocupación', 'Alertas operativas en un solo lugar', 'Tableros publicados por Administración'] },
    { name: 'Administración', icon: settingsOutline, summary: 'Mantén la flota y los datos al día.',
      points: ['Buques, puertos, viajes y mantenimientos', 'Usuarios y acceso por rol', 'Tableros a medida para Gerencia'] },
  ];

  readonly routes = [
    { from: 'Shanghái', country: 'China' },
    { from: 'Miami', country: 'Estados Unidos' },
  ];

  readonly questions = [
    { q: '¿Necesito una cuenta para comparar contenedores?', a: 'No. El catálogo, las rutas y las guías son públicos. La cuenta te permite consultar tus embarques y recibir notificaciones.' },
    { q: '¿Puedo buscar un envío sin el código del contenedor?', a: 'Sí. También puedes buscar por el nombre del buque o por un puerto.' },
    { q: '¿Qué tan exacta es la fecha estimada de llegada?', a: 'Se calcula con el último movimiento registrado del viaje y puede cambiar si el buque se retrasa; siempre verás la más reciente en el detalle del envío.' },
    { q: '¿Dónde están los paneles de la empresa?', a: 'Entra con tu cuenta de Gerencia o Administración: NaviPort abre directamente el panel de tu rol.' },
  ];

  readonly accessMode = computed<AccessMode | null>(() => {
    const mode = this.query().get('acceso');
    return mode === 'login' || mode === 'registro' ? mode : null;
  });

  ionViewWillLeave(): void {
    this.access()?.dismissForNavigation();
  }

  setAccessMode(mode: AccessMode | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: mode ? { acceso: mode } : { acceso: null, destino: null },
      queryParamsHandling: 'merge',
      preserveFragment: true,
      replaceUrl: true,
    });
  }
}
