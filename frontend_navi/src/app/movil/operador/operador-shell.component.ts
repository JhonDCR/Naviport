import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { watchMobileSession } from '../../core/mobile-auth.guard';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { IonContent, IonRefresher, IonRefresherContent, IonToast } from '@ionic/angular';
import { filter } from 'rxjs';
import { MobileNavbarComponent } from '../../shared/components/mobile-navbar/mobile-navbar.component';
import { PermisoSheetComponent } from '../../shared/components/permiso-sheet/permiso-sheet.component';
import { ConfirmSheetComponent } from '../../shared/components/confirm-sheet/confirm-sheet.component';
import { OfflineBannerComponent } from '../../shared/components/offline-banner/offline-banner.component';
import { RefrescoDePagina } from '../refresco-de-pagina';
import { InspeccionesPendientesService } from './inspecciones-pendientes.service';

@Component({
  selector: 'app-operador-shell',
  templateUrl: './operador-shell.component.html',
  styleUrls: ['./operador-shell.component.scss'],
  imports: [IonContent, IonRefresher, IonRefresherContent, IonToast, RouterOutlet, MobileNavbarComponent, OfflineBannerComponent, PermisoSheetComponent, ConfirmSheetComponent],
})
export class OperadorShellComponent {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly currentUrl = signal(this.router.url);
  /** Deslizar hacia abajo recarga la pantalla activa, si sabe hacerlo. */
  readonly refresco = new RefrescoDePagina();
  readonly pendientes = inject(InspeccionesPendientesService);
  /** Resultado del envío de inspecciones guardadas sin conexión, en palabras del operador. */
  readonly syncMessage = computed(() => {
    const result = this.pendientes.lastResult();
    if (!result) return null;
    const parts: string[] = [];
    if (result.sent) parts.push(`${result.sent} ${result.sent === 1 ? 'inspección enviada' : 'inspecciones enviadas'}`);
    if (result.rejected) parts.push(`${result.rejected} rechazada${result.rejected === 1 ? '' : 's'} por el servidor (revisa el código)`);
    return parts.join(' · ');
  });
  /** El escáner va a sangre (la cámara llega al borde superior); la barra inferior sigue visible. */
  readonly isScannerView = computed(() => this.currentUrl().includes('/operador/escaner'));

  /** El chat ocupa toda la pantalla, sin la barra. */
  readonly esChat = computed(() => /\/operador\/consultas\//.test(this.currentUrl()));

  constructor() {
    watchMobileSession('operador');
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
