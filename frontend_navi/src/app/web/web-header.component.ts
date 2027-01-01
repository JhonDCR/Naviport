import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  arrowForward, boatOutline, chevronDown, clipboardOutline, cubeOutline, locateOutline,
  closeOutline, mapOutline, menuOutline, notificationsOutline, personCircleOutline, phonePortraitOutline, shieldCheckmarkOutline, statsChartOutline,
} from 'ionicons/icons';
import { filter } from 'rxjs';
import { prefersMobileUi } from '../core/plataforma';
import { WebSessionService } from './acceso/web-session.service';
import { NaviportLogoComponent } from './shared/ui/naviport-logo.component';
import { SignOutDialogComponent } from './shared/ui/sign-out-dialog.component';
import { doorOutline } from './shared/ui/web-icons';
import { WebThemeButtonComponent } from './shared/ui/web-theme-button.component';

let nextHeaderId = 0;

const groups = [
  { name: 'Servicios', links: [
    { title: 'Rutas marítimas', summary: 'Calcula cuándo llegaría tu carga.', path: '/rutas-maritimas', icon: mapOutline },
    { title: 'Seguimiento de embarques', summary: 'Comprueba tu código y lee tu ficha.', path: '/seguimiento-maritimo', icon: locateOutline },
  ] },
  { name: 'Contenedores', links: [
    { title: 'Tipos y dimensiones', summary: 'Mira si tu carga pasa por la puerta.', path: '/contenedores', icon: cubeOutline },
    { title: 'Preparar la carga', summary: 'Espacio, datos y papeles de aduana.', path: '/preparar-embarque', icon: clipboardOutline },
  ] },
  { name: 'Mis envíos', client: true, links: [
    { title: 'Ver mis envíos', summary: 'Busca tus contenedores y abre su historial.', path: '/portal-cliente/envios', icon: boatOutline },
    { title: 'Resumen de embarques', summary: 'Consulta lo que está en curso y lo completado.', path: '/portal-cliente', icon: statsChartOutline },
    { title: 'Notificaciones', summary: 'Revisa las novedades de tus embarques.', path: '/portal-cliente/notificaciones', icon: notificationsOutline },
  ] },
  { name: 'Plataforma', links: [
    { title: 'Operación de flota', summary: 'Quién registra cada movimiento.', path: '/operacion-de-flota', icon: statsChartOutline },
    { title: 'Privacidad y términos', summary: 'Qué guardamos, para qué y tus derechos.', path: '/privacidad', icon: shieldCheckmarkOutline },
  ] },
];

@Component({
  selector: 'app-web-header',
  imports: [IonIcon, NaviportLogoComponent, RouterLink, RouterLinkActive, SignOutDialogComponent, WebThemeButtonComponent],
  templateUrl: './web-header.component.html',
  styleUrl: './web-header.component.scss',
  host: {
    '(document:keydown.escape)': 'escape($event)',
    '(document:click)': 'dismissOutside($event)',
  },
})
export class WebHeaderComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly router = inject(Router);
  private readonly account = inject(WebSessionService);

  readonly session = this.account.session;
  /** «Mis envíos» solo aparece con la cuenta abierta: sin ella, sus tres enlaces acababan en el mismo acceso. */
  readonly groups = computed(() => {
    const role = this.session()?.usuario.rol;
    return groups.filter((group) => !group.client || role === 'cliente');
  });
  readonly open = signal<{ name: string; preview: boolean } | null>(null);
  /** Menú de teléfono: reúne las secciones, el registro y el paso a la app. */
  readonly menu = signal(false);
  readonly telefono = prefersMobileUi();
  readonly id = `web-nav-${++nextHeaderId}`;
  readonly icons = { arrowForward, closeOutline, menuOutline, phonePortraitOutline, boatOutline, chevronDown, doorOutline, personCircleOutline };
  readonly profilePath = computed(() => {
    const role = this.session()?.usuario.rol;
    return role === 'admin' ? '/admin/perfil' : role === 'gerente' ? '/gerente/perfil' : '/portal-cliente/perfil';
  });

  constructor() {
    this.router.events.pipe(
      filter((event) => event instanceof NavigationStart),
      takeUntilDestroyed(),
    ).subscribe(() => this.cerrar());
  }

  cerrar(): void {
    this.open.set(null);
    this.menu.set(false);
  }

  show(event: PointerEvent, name: string): void {
    if (event.pointerType === 'mouse' && !this.host.querySelector('.nav-panel :focus')) {
      this.open.set({ name, preview: true });
    }
  }

  leave(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && !this.host.querySelector('.nav-panel :focus')) this.open.set(null);
  }

  leaveFocus(event: FocusEvent): void {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) this.open.set(null);
  }

  toggle(name: string): void {
    this.open.update((active) => active?.name === name && !active.preview ? null : { name, preview: false });
  }

  escape(event: Event): void {
    if (!this.open()) {
      this.menu.set(false);
      return;
    }
    if (this.host.querySelector('.primary-nav :focus')) {
      this.host.querySelector<HTMLButtonElement>('.nav-trigger[aria-expanded="true"]')?.focus();
      event.preventDefault();
    }
    this.open.set(null);
  }

  dismissOutside(event: MouseEvent): void {
    if (this.open() && !this.host.contains(event.target as Node)) this.open.set(null);
  }

  signOut(): void {
    this.open.set(null);
    void this.account.signOut().catch(() => undefined);
    // Tras cerrar sesión se vuelve al sitio; con la vista móvil forzada, su guard lleva a la app.
    void this.router.navigateByUrl('/servicios', { replaceUrl: true });
  }

}
