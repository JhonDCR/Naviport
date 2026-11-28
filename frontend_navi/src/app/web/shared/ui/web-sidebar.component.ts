import { Component, DestroyRef, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { IsActiveMatchOptions, Params, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { boatOutline, logOutOutline, menuOutline } from 'ionicons/icons';
import { WebSessionService } from '../../acceso/web-session.service';
import { WebThemeButtonComponent } from './web-theme-button.component';

export interface WebNavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
  query?: Params;
  queryMatch?: 'exact' | 'subset';
}

@Component({
  selector: 'app-web-sidebar',
  imports: [IonIcon, RouterLink, RouterLinkActive, WebThemeButtonComponent],
  templateUrl: './web-sidebar.component.html',
  styleUrl: './web-sidebar.component.scss',
})
export class WebSidebarComponent {
  private readonly account = inject(WebSessionService);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly sidebar = viewChild.required<ElementRef<HTMLElement>>('sidebar');
  readonly area = input.required<string>();
  readonly items = input.required<readonly WebNavItem[]>();
  readonly pageMatch: IsActiveMatchOptions = { paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' };
  readonly sectionMatch: IsActiveMatchOptions = { ...this.pageMatch, paths: 'subset' };
  readonly queryExact: IsActiveMatchOptions = { ...this.pageMatch, queryParams: 'exact' };
  readonly querySubset: IsActiveMatchOptions = { ...this.pageMatch, queryParams: 'subset' };
  readonly home = input.required<string>();
  readonly menuId = input.required<string>();
  readonly compact = signal(false);
  readonly name = computed(() => this.account.session()?.usuario.nombre.trim() || '');
  readonly boat = boatOutline;
  readonly menu = menuOutline;
  readonly exit = logOutOutline;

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

  close(): void {
    const menu = this.sidebar().nativeElement;
    if (this.compact() && menu.matches(':popover-open')) menu.hidePopover();
  }

  signOut(): void {
    this.close();
    void this.account.signOut().catch(() => undefined);
    void this.router.navigateByUrl('/servicios', { replaceUrl: true });
  }
}
