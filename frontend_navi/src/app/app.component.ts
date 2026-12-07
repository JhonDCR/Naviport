import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { registerNaviIcons } from './shared/icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  constructor() {
    registerNaviIcons();
    const darkMode = localStorage.getItem('naviport_dark_mode') === 'true';
    document.documentElement.classList.toggle('navi-dark', darkMode);
    document.body.classList.toggle('navi-dark', darkMode);
  }
}
