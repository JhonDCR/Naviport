import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { watchMobileSession } from '../../core/mobile-auth.guard';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { IonContent, IonRefresher, IonRefresherContent } from '@ionic/angular';
import { filter } from 'rxjs';
import { MobileNavbarComponent } from '../../shared/components/mobile-navbar/mobile-navbar.component';
import { PermisoSheetComponent } from '../../shared/components/permiso-sheet/permiso-sheet.component';
import { ConfirmSheetComponent } from '../../shared/components/confirm-sheet/confirm-sheet.component';
import { OfflineBannerComponent } from '../../shared/components/offline-banner/offline-banner.component';
import { RefrescoDePagina } from '../refresco-de-pagina';

@Component({
  selector: 'app-cliente-shell',
  templateUrl: './cliente-shell.component.html',
  styleUrls: ['./cliente-shell.component.scss'],
  imports: [IonContent, IonRefresher, IonRefresherContent, RouterOutlet, MobileNavbarComponent, OfflineBannerComponent, PermisoSheetComponent, ConfirmSheetComponent],
})
export class ClienteShellComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentUrl = signal(this.router.url);
  /** Deslizar hacia abajo recarga la pantalla activa, si sabe hacerlo. */
  readonly refresco = new RefrescoDePagina();
  readonly isDetailView = computed(() => /\/cliente\/(detalle|consultas)\//.test(this.currentUrl()));

  constructor() {
    watchMobileSession('cliente');
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
      });
  }
}
