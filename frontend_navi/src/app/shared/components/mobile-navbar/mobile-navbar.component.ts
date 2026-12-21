import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { filter } from 'rxjs';
import { HapticsNativeService } from '../../../core/native/haptics-native.service';

export interface NavbarItem {
  ruta: string;
  etiqueta: string;
  icono: string;
}

const ITEMS: Record<'cliente' | 'operador', readonly NavbarItem[]> = {
  cliente: [
    { ruta: '/cliente/inicio', etiqueta: 'Inicio', icono: 'home' },
    { ruta: '/cliente/seguimiento', etiqueta: 'Envíos', icono: 'map' },
    { ruta: '/cliente/cotizaciones', etiqueta: 'Cotizar', icono: 'pricetag' },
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

  readonly mode = input<'cliente' | 'operador'>('cliente');
  readonly currentUrl = signal(this.router.url);
  readonly items = computed(() => ITEMS[this.mode()]);

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
  }

  isActive(segment: string): boolean {
    return this.currentUrl().includes(segment);
  }

  tocar(): void {
    void this.haptics.impactLight();
  }
}
