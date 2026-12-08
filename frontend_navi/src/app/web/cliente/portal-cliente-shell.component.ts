import { Component, ElementRef, afterNextRender, afterRenderEffect, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { cubeOutline, documentTextOutline, headsetOutline, homeOutline, notificationsOutline, personCircleOutline } from 'ionicons/icons';
import { WebActivityComponent } from '../shared/ui/web-activity.component';
import { WebSidebarComponent } from '../shared/ui/web-sidebar.component';
import { WebThemeHost } from '../shared/ui/web-theme';
import { WebSessionService } from '../acceso/web-session.service';
import { WebFrameComponent } from '../referencia/web-frame.component';
import type { ClientePage } from './cliente.page';

const portal = '/portal-cliente';
const navigation = [
  { path: portal, label: 'Resumen', icon: homeOutline, exact: true },
  { path: portal + '/envios', label: 'Mis envíos', icon: cubeOutline, exact: false },
  { path: portal + '/cotizaciones', label: 'Cotizaciones', icon: documentTextOutline, exact: true },
  { path: portal + '/notificaciones', label: 'Notificaciones', icon: notificationsOutline, exact: true },
  { path: portal + '/soporte', label: 'Soporte', icon: headsetOutline, exact: true },
  { path: portal + '/perfil', label: 'Mi perfil', icon: personCircleOutline, exact: true },
];
const sections = new Set(navigation.map(({ path }) => path));

function pathname(url: string): string {
  return url.split(/[?#]/, 1)[0];
}

function inPortal(path: string): boolean {
  return path === portal || path.startsWith(portal + '/');
}

@Component({
  selector: 'app-portal-cliente-shell',
  imports: [RouterOutlet, WebFrameComponent, WebSidebarComponent, WebActivityComponent],
  hostDirectives: [WebThemeHost],
  templateUrl: './portal-cliente-shell.component.html',
  styleUrl: './portal-cliente-shell.component.scss',
})
export class PortalClienteShellComponent {
  private readonly router = inject(Router);
  private readonly account = inject(WebSessionService);
  private readonly frame = viewChild.required(WebFrameComponent);
  private readonly view = viewChild<ElementRef<HTMLElement>>('view');
  private readonly scroll = signal<HTMLElement | null>(null);
  private readonly positions = new Map<string, number>();
  private readonly pendingTop = signal<number | null>(null);
  readonly activeView = signal<Partial<Pick<ClientePage, 'seccion' | 'ready'>> | null>(null);
  readonly listViewport = computed(() => {
    const section = this.activeView()?.seccion?.();
    return section === 'envios' || section === 'notificaciones';
  });
  readonly navigation = navigation;

  constructor() {
    afterNextRender(() => {
      void this.frame().getScrollElement().then((element) => this.scroll.set(element));
    });
    effect(() => {
      this.account.session();
      this.positions.clear();
    });
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.rememberScroll(pathname(event.url));
      }
      if (event instanceof NavigationEnd) {
        const next = pathname(event.urlAfterRedirects);
        if (inPortal(next)) this.pendingTop.set(this.positions.get(next) ?? 0);
      }
      if (event instanceof NavigationCancel || event instanceof NavigationError) {
        const view = this.view()?.nativeElement;
        if (view) view.style.minHeight = '';
      }
    });
    afterRenderEffect(() => {
      const top = this.pendingTop();
      const scroll = this.activeScroll();
      if (top === null || !scroll || (top > 0 && this.activeView()?.ready?.() === false)) return;

      const view = this.view()?.nativeElement;
      if (view) view.style.minHeight = '';
      scroll.scrollTo({ top, behavior: 'instant' });
      this.pendingTop.set(null);
    });
  }

  private rememberScroll(next: string): void {
    const current = pathname(this.router.url);
    const scroll = this.activeScroll();
    if (!scroll || !inPortal(current) || current === next) return;

    if (sections.has(current) && this.pendingTop() === null) this.positions.set(current, scroll.scrollTop);
    this.pendingTop.set(null);
    const view = this.view()?.nativeElement;
    // Keep the scroll range while the incoming view replaces the outgoing content.
    if (view) view.style.minHeight = inPortal(next) && scroll === this.scroll() && scroll.scrollTop > 0
      ? `${view.offsetHeight}px` : '';
  }

  private activeScroll(): HTMLElement | null {
    const list = this.view()?.nativeElement.querySelector<HTMLElement>('[data-list-scroll]');
    return list && getComputedStyle(list).overflowY === 'auto' ? list : this.scroll();
  }
}
