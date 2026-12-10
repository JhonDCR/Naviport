import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { DeviceUiNativeService } from './core/native/device-ui-native.service';
import { registerNaviIcons } from './shared/icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly deviceUi = inject(DeviceUiNativeService);

  constructor() {
    registerNaviIcons();
    const darkMode = localStorage.getItem('naviport_dark_mode') === 'true';
    document.documentElement.classList.toggle('navi-dark', darkMode);
    document.body.classList.toggle('navi-dark', darkMode);
    void this.deviceUi.initialize(darkMode);
  }
}
