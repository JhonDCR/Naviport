import { Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { NaviportApiService } from './core/naviport-api.service';
import { isPublicWebUrl, mobileStartUrl, mobileViewportQuery } from './core/vista-movil';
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

  constructor() {
    registerNaviIcons();
    const darkMode = localStorage.getItem('naviport_dark_mode') === 'true';
    document.documentElement.classList.toggle('navi-dark', darkMode);
    document.body.classList.toggle('navi-dark', darkMode);
    void this.deviceUi.initialize(darkMode);
    this.followMobileViewport();
  }

  /** Al pasar a vista móvil (p. ej. modo dispositivo de devtools) la web pública cede el paso a la app. */
  private followMobileViewport(): void {
    const query = mobileViewportQuery();
    if (!query) return;
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches || !isPublicWebUrl(this.router.url)) return;
      void this.router.navigateByUrl(mobileStartUrl(this.api.getToken(), this.api.getStoredUser()?.rol));
    };
    query.addEventListener('change', onChange);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
  }
}
