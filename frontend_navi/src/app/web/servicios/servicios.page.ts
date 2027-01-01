import { Component, computed, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import {
  arrowForward, boatOutline, chevronDown, clipboardOutline, cubeOutline, locateOutline,
} from 'ionicons/icons';
import { AccesoWebPage } from '../acceso/acceso-web.page';
import type { AccessMode } from '../acceso/acceso-web.page';
import { webRoleHome } from '../acceso/web-role.guard';
import { WebSessionService } from '../acceso/web-session.service';
import { WebFooterComponent } from '../web-footer.component';
import { WebHeaderComponent } from '../web-header.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { irA } from '../referencia/ir-a';
import { PanelShowcaseComponent } from './panel-showcase.component';
import { ViajeCarouselComponent } from './viaje-carousel.component';

/**
 * Página de entrada para cualquier visitante: qué es NaviPort, qué hace cada rol y cómo empezar.
 * El acceso y el registro se abren encima (`?acceso=login|registro`) sin salir de la página.
 */
@Component({
  selector: 'app-servicios',
  templateUrl: './servicios.page.html',
  styleUrl: './servicios.page.scss',
  imports: [AccesoWebPage, IonContent, IonIcon, PanelShowcaseComponent, RouterLink, ViajeCarouselComponent, WebFooterComponent, WebHeaderComponent, WebActivityComponent],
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
  readonly irA = irA;
  readonly icons = { arrowForward, chevronDown };
  /** Con sesión abierta, la llamada principal lleva directo al área del usuario. */
  readonly home = computed(() => webRoleHome(this.session()?.usuario.rol));

  readonly tasks = [
    { title: '¿Cuándo llegaría?', text: 'Elige el puerto y la fecha de salida, y mira el viaje día a día.', path: '/rutas-maritimas', icon: boatOutline },
    { title: '¿Pasa por la puerta?', text: 'Comprueba si tu pieza más grande pasa por la puerta.', path: '/contenedores', icon: cubeOutline },
    { title: '¿Cuánto espacio necesito?', text: 'Calcula tu contenedor y conoce los papeles de la aduana.', path: '/preparar-embarque', icon: clipboardOutline },
    { title: '¿Mi código está bien?', text: 'Compruébalo al instante y aprende a leer cada estado.', path: '/seguimiento-maritimo', icon: locateOutline },
  ];

  readonly questions = [
    { q: '¿Cuánto cuesta usar NaviPort?', a: 'Crear la cuenta, pedir un precio y seguir tus envíos no cuesta nada. Solo hay un valor cuando aceptas la cotización de un flete.' },
    { q: '¿Pedir un precio me compromete?', a: 'No. Recibes el valor en tu cuenta y decides con calma. El compromiso empieza cuando tú lo aceptas.' },
    { q: '¿Cómo me entero si mi carga se retrasa?', a: 'Te llega un aviso con la nueva fecha. En el detalle del envío siempre verás la más reciente.' },
    { q: '¿Otras empresas pueden ver mis envíos?', a: 'No. Cada cuenta ve solo lo suyo y el servidor lo comprueba en cada consulta.' },
    { q: 'Trabajo en la naviera, ¿por dónde entro?', a: 'Por el mismo botón «Acceder». NaviPort reconoce tu puesto y abre tu panel.' },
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
