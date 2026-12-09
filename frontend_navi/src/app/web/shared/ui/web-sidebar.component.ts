import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { IsActiveMatchOptions, Params, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline, chevronBackOutline, chevronForwardOutline, menuOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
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
  imports: [IonIcon, RouterLink, RouterLinkActive, SignOutDialogComponent, WebThemeButtonComponent],
  templateUrl: './web-sidebar.component.html',
  styleUrl: './web-sidebar.component.scss',
  host: { '[class.is-collapsed]': 'collapsed()' },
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
  readonly autoCollapse = input(false);
  private readonly preference = signal(readCollapsed());
  /** Vuelve a la regla automática (o a la preferencia guardada) cada vez que cambia `autoCollapse`. */
  readonly collapsed = linkedSignal(() => this.autoCollapse() || this.preference());
  readonly name = computed(() => this.account.session()?.usuario.nombre.trim() || '');
  readonly boat = boatOutline;
  readonly menu = menuOutline;
  readonly exit = doorOutline;
  readonly expand = chevronForwardOutline;
  readonly shrink = chevronBackOutline;

  constructor() {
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
    this.collapsed.set(next);
    if (this.autoCollapse()) return;
    this.preference.set(next);
    try { localStorage.setItem(collapsedKey, next ? '1' : '0'); } catch { /* Solo en memoria. */ }
  }

  close(): void {
    const menu = this.sidebar().nativeElement;
    if (this.compact() && menu.matches(':popover-open')) menu.hidePopover();
  }

  signOut(): void {
    void this.account.signOut().catch(() => undefined);
    void this.router.navigateByUrl('/servicios', { replaceUrl: true });
  }
}
