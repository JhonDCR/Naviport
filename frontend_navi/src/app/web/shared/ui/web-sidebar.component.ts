import { Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { IsActiveMatchOptions, Params, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { chevronBackOutline, chevronForwardOutline, menuOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { NaviportLogoComponent } from './naviport-logo.component';
import { SignOutDialogComponent } from './sign-out-dialog.component';
import { doorOutline } from './web-icons';
import { WebThemeButtonComponent } from './web-theme-button.component';

export interface WebNavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
  query?: Params;
  queryMatch?: 'exact' | 'subset';
  /** Título del grupo del menú; los ítems seguidos con el mismo título se muestran juntos. */
  group?: string;
  /** Pendientes del apartado; `0` u omitido no muestra marca. */
  badge?: number;
  /** En pantallas pequeñas también aparece en la barra superior. */
  pinned?: boolean;
}

const collapsedKey = 'naviport.web-sidebar-collapsed';

function readCollapsed(): boolean {
  try { return localStorage.getItem(collapsedKey) === '1'; } catch { return false; }
}

/**
 * Menú lateral de la web. En escritorio puede contraerse a solo íconos (la preferencia se recuerda en este navegador);
 * `autoCollapse` lo contrae al entrar en pantallas que necesitan todo el ancho, como el editor de tableros.
 * Por debajo de 820 px se convierte en una barra con menú emergente.
 */
@Component({
  selector: 'app-web-sidebar',
  imports: [IonIcon, NaviportLogoComponent, RouterLink, RouterLinkActive, SignOutDialogComponent, WebThemeButtonComponent],
  templateUrl: './web-sidebar.component.html',
  styleUrl: './web-sidebar.component.scss',
  host: { '[class.is-collapsed]': 'collapsed()', '[class.is-animating]': 'animating()' },
})
export class WebSidebarComponent {
  private readonly account = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly sidebar = viewChild.required<ElementRef<HTMLElement>>('sidebar');
  readonly items = input.required<readonly WebNavItem[]>();
  readonly pageMatch: IsActiveMatchOptions = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };
  readonly sectionMatch: IsActiveMatchOptions = { ...this.pageMatch, paths: 'subset' };
  readonly queryExact: IsActiveMatchOptions = { ...this.pageMatch, queryParams: 'exact' };
  readonly querySubset: IsActiveMatchOptions = { ...this.pageMatch, queryParams: 'subset' };
  readonly home = input.required<string>();
  readonly menuId = input.required<string>();
  readonly compact = signal(false);
  /** Solo el botón anima el ancho: el cambio automático al abrir el editor es inmediato, sin redibujar el lienzo en cada fotograma. */
  readonly animating = signal(false);
  private animationTimer?: ReturnType<typeof setTimeout>;
  readonly autoCollapse = input(false);
  private readonly preference = signal(readCollapsed());
  /** Vuelve a la regla automática (o a la preferencia guardada) cada vez que cambia `autoCollapse`. */
  readonly collapsed = linkedSignal(() => this.autoCollapse() || this.preference());
  readonly name = computed(() => this.account.session()?.usuario.nombre.trim() || '');
  readonly initials = computed(() => this.name().split(/\s+/u).slice(0, 2).map(word => word.charAt(0).toUpperCase()).join('') || 'N');
  readonly role = computed(() => this.account.session()?.usuario.rol === 'admin' ? 'Administración' : 'Gerencia');
  /** Ruta de «Mi perfil»: se abre desde el nombre de la cuenta. */
  readonly profile = input('');
  readonly icons = { chevronBackOutline, chevronForwardOutline, doorOutline, menuOutline };
  readonly groups = computed(() => {
    const groups: { label: string; items: WebNavItem[] }[] = [];
    for (const item of this.items()) {
      const label = item.group ?? '';
      const last = groups.at(-1);
      if (last?.label === label) last.items.push(item);
      else groups.push({ label, items: [item] });
    }
    return groups;
  });
  readonly pinned = computed(() => this.items().filter(item => item.pinned));
  /** Sección abierta, para la barra superior de pantallas pequeñas. */
  readonly section = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    const path = url.split(/[?#]/u, 1)[0];
    if (path === this.profile()) return 'Mi perfil';
    return this.items().find(item => path === item.path || path.startsWith(item.path + '/'))?.label ?? '';
  });

  constructor() {
    // Si el menú no cabe entero, la sección abierta queda a la vista y no tapada por la ficha de la cuenta.
    afterRenderEffect(() => {
      this.section();
      this.items();
      this.sidebar().nativeElement.querySelector('nav [aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    });
    afterNextRender(() => {
      const media = matchMedia('(max-width: 820px)');
      const sync = () => {
        if (this.compact() && !media.matches) this.close();
        this.compact.set(media.matches);
      };
      sync();
      media.addEventListener('change', sync);
      this.destroy.onDestroy(() => media.removeEventListener('change', sync));
    });
  }

  /** El cambio manual fuera del editor se recuerda como preferencia. */
  toggleCollapsed(): void {
    const next = !this.collapsed();
    clearTimeout(this.animationTimer);
    this.animating.set(true);
    this.animationTimer = setTimeout(() => this.animating.set(false), 220);
    this.collapsed.set(next);
    if (this.autoCollapse()) return;
    this.preference.set(next);
    try { localStorage.setItem(collapsedKey, next ? '1' : '0'); } catch { /* Solo en memoria. */ }
  }

  describe(item: WebNavItem): string {
    return item.badge ? `${item.label}, ${item.badge} ${item.badge === 1 ? 'pendiente' : 'pendientes'}` : item.label;
  }

  close(): void {
    const menu = this.sidebar().nativeElement;
    if (this.compact() && menu.matches(':popover-open')) menu.hidePopover();
  }

  signOut(): void {
    void this.account.signOut().catch(() => undefined);
    // Tras cerrar sesión se entra de nuevo por la introducción; en escritorio su guard lleva a /servicios.
    void this.router.navigateByUrl('/introduccion', { replaceUrl: true });
  }
}
