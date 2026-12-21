import { Component, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { NaviportApiService } from './core/naviport-api.service';
import { cerrarSesionesAlPasarAMovil, contextoDeVista, destinoParaLaVista } from './core/cambio-de-vista';
import { PlataformaService } from './core/plataforma';
import { aplicarTema, temaInicial } from './core/tema';
import { DeviceUiNativeService } from './core/native/device-ui-native.service';
import { registerNaviIcons } from './shared/icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly deviceUi = inject(DeviceUiNativeService);
  private readonly router = inject(Router);
  private readonly api = inject(NaviportApiService);
  private readonly plataforma = inject(PlataformaService);

  constructor() {
    registerNaviIcons();
    // Tema del dispositivo o claro; nunca el del sistema (regla en core/tema.ts).
    const darkMode = temaInicial();
    aplicarTema(darkMode);
    void this.deviceUi.initialize(darkMode);
    this.followMobileViewport();
  }

  /**
   * Al cambiar entre web y vista móvil (pantalla, emulador o `?vista=`), la ruta activa se vuelve a evaluar con
   * las reglas de `core/cambio-de-vista.ts`; pasar a móvil además cierra toda sesión. Al arrancar no hace falta: las rutas ya deciden.
   */
  private followMobileViewport(): void {
    let previous = this.plataforma.modoMovil();
    effect(() => {
      const mobile = this.plataforma.modoMovil();
      if (mobile === previous) return;
      previous = mobile;
      untracked(() => {
        const url = this.router.url;
        const destino = mobile
          ? cerrarSesionesAlPasarAMovil(this.api, url)
          : destinoParaLaVista(url, false, contextoDeVista(this.api));
        if (destino && destino !== url) void this.router.navigateByUrl(destino, { replaceUrl: true });
      });
    });
  }
}
