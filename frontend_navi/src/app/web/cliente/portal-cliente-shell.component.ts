import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, afterRenderEffect, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { cubeOutline, documentTextOutline, headsetOutline, homeOutline, personCircleOutline } from 'ionicons/icons';
import { WebSessionService } from '../acceso/web-session.service';
import { ChatSoporteComponent } from '../shared/soporte/chat-soporte.component';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { NaviportLogoComponent } from '../shared/ui/naviport-logo.component';
import { SignOutDialogComponent } from '../shared/ui/sign-out-dialog.component';
import { doorOutline } from '../shared/ui/web-icons';
import { WebThemeButtonComponent } from '../shared/ui/web-theme-button.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { CampanaComponent } from './avisos/campana.component';
import { AvisosPendientes } from './avisos-pendientes.service';
import { BuscarEnvioComponent } from './buscar-envio.component';
import type { ClientePage } from './cliente.page';

const portal = '/portal-cliente';
const navigation = [
  { path: portal, label: 'Inicio', icon: homeOutline, exact: true },
  { path: portal + '/envios', label: 'Envíos', icon: cubeOutline, exact: false },
  { path: portal + '/cotizaciones', label: 'Cotizaciones', icon: documentTextOutline, exact: false },
  { path: portal + '/soporte', label: 'Ayuda', icon: headsetOutline, exact: false },
];
/** Secciones cuya posición de desplazamiento se recuerda al volver. */
const sections = new Set([...navigation.map(({ path }) => path), portal + '/notificaciones']);

function pathname(url: string): string {
  return url.split(/[?#]/, 1)[0];
}

function inPortal(path: string): boolean {
  return path === portal || path.startsWith(portal + '/');
}

/**
 * Marco del Cliente: barra superior con las secciones y cuatro controles de ícono. En teléfono las secciones
 * pasan a una barra inferior. Sus estilos (`.client-portal`) son la base visual de todas las pantallas del Cliente.
 */
@Component({
  selector: 'app-portal-cliente-shell',
  imports: [BuscarEnvioComponent, CampanaComponent, ChatSoporteComponent, IonContent, IonIcon, NaviportLogoComponent, RouterLink, RouterLinkActive, RouterOutlet, SignOutDialogComponent, WebActivityComponent, WebThemeButtonComponent],
  hostDirectives: [WebThemeHost],
  templateUrl: './portal-cliente-shell.component.html',
  styleUrl: './portal-cliente-shell.component.scss',
  encapsulation: ViewEncapsulation.None,
})
export class PortalClienteShellComponent {
  private readonly router = inject(Router);
  private readonly account = inject(WebSessionService);
  private readonly notices = inject(AvisosPendientes);
  private readonly content = viewChild.required(IonContent);
  private readonly view = viewChild<ElementRef<HTMLElement>>('view');
  private readonly scroll = signal<HTMLElement | null>(null);
  private readonly positions = new Map<string, number>();
  private readonly pendingTop = signal<number | null>(null);
  readonly activeView = signal<Partial<Pick<ClientePage, 'ready'>> | null>(null);
  readonly navigation = navigation;
  readonly icons = { doorOutline, personCircleOutline };

  constructor() {
    this.notices.seguir(inject(DestroyRef));
    afterNextRender(() => {
      void this.content().getScrollElement().then((element) => this.scroll.set(element));
    });
    effect((onCleanup) => {
      const token = this.account.session()?.accessToken;
      this.positions.clear();
      if (!token) return;
      const request = new AbortController();
      onCleanup(() => request.abort());
      void this.notices.load(request.signal);
    });
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) this.rememberScroll(pathname(event.url));
      if (event instanceof NavigationEnd) {
        const next = pathname(event.urlAfterRedirects);
        if (inPortal(next)) this.pendingTop.set(this.positions.get(next) ?? 0);
      }
      if (event instanceof NavigationCancel || event instanceof NavigationError) this.holdHeight(false);
    });
    afterRenderEffect(() => {
      const top = this.pendingTop();
      const scroll = this.scroll();
      if (top === null || !scroll || (top > 0 && this.activeView()?.ready?.() === false)) return;

      this.holdHeight(false);
      scroll.scrollTo({ top, behavior: 'instant' });
      this.pendingTop.set(null);
    });
  }

  signOut(): void {
    void this.account.signOut().catch(() => undefined);
    // Tras cerrar sesión se vuelve al sitio; con la vista móvil forzada, su guard lleva a la app.
    void this.router.navigateByUrl('/servicios', { replaceUrl: true });
  }

  private rememberScroll(next: string): void {
    const current = pathname(this.router.url);
    const scroll = this.scroll();
    if (!scroll || !inPortal(current) || current === next) return;

    if (sections.has(current) && this.pendingTop() === null) this.positions.set(current, scroll.scrollTop);
    this.pendingTop.set(null);
    this.holdHeight(inPortal(next) && scroll.scrollTop > 0);
  }

  /** Conserva el alto mientras la vista entrante reemplaza a la saliente, para que la página no salte. */
  private holdHeight(hold: boolean): void {
    const view = this.view()?.nativeElement;
    if (view) view.style.minHeight = hold ? `${view.offsetHeight}px` : '';
  }
}
