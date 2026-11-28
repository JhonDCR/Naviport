import { afterNextRender, computed, DestroyRef, Directive, inject, Injectable, signal } from '@angular/core';

const storageKey = 'naviport.web-theme';

@Injectable({ providedIn: 'root' })
export class WebTheme {
  private readonly preference = signal(this.read());
  private readonly systemDark = signal(false);
  readonly dark = computed(() => this.preference() === 'dark' || (!this.preference() && this.systemDark()));

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const media = matchMedia('(prefers-color-scheme: dark)');
      const sync = () => this.systemDark.set(media.matches);
      sync();
      media.addEventListener('change', sync);
      destroy.onDestroy(() => media.removeEventListener('change', sync));
    });
  }

  toggle(): void {
    const theme = this.dark() ? 'light' : 'dark';
    this.preference.set(theme);
    try { localStorage.setItem(storageKey, theme); } catch { /* Use the in-memory preference. */ }
  }

  private read(): 'light' | 'dark' | null {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch {
      return null;
    }
  }
}

@Directive({
  host: {
    class: 'nav-web',
    '[class.nav-web-dark]': 'theme.dark()',
  },
})
export class WebThemeHost {
  readonly theme = inject(WebTheme);
}
