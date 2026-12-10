import { afterNextRender, computed, DestroyRef, Directive, effect, inject, Injectable, signal } from '@angular/core';

const storageKey = 'naviport.web-theme';
const mobileStorageKey = 'naviport_dark_mode';

@Injectable({ providedIn: 'root' })
export class WebTheme {
  private readonly preference = signal(this.read());
  private readonly systemDark = signal(false);
  readonly dark = computed(() => this.preference() === 'dark' || (!this.preference() && this.systemDark()));

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      this.syncDocument(this.dark());
    });
    afterNextRender(() => {
      const media = matchMedia('(prefers-color-scheme: dark)');
      const sync = () => this.systemDark.set(media.matches);
      sync();
      media.addEventListener('change', sync);
      const onStorage = (event: StorageEvent) => {
        if (event.key === storageKey || event.key === mobileStorageKey) {
          this.preference.set(this.read());
        }
      };
      window.addEventListener('storage', onStorage);
      destroy.onDestroy(() => {
        media.removeEventListener('change', sync);
        window.removeEventListener('storage', onStorage);
      });
    });
  }

  toggle(): void {
    const theme = this.dark() ? 'light' : 'dark';
    this.preference.set(theme);
    this.syncDocument(theme === 'dark');
    try {
      localStorage.setItem(storageKey, theme);
      localStorage.setItem(mobileStorageKey, String(theme === 'dark'));
    } catch { /* Use the in-memory preference. */ }
  }

  private syncDocument(dark: boolean): void {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('nav-web-dark', dark);
    document.documentElement.classList.toggle('navi-dark', dark);
    document.body?.classList.toggle('navi-dark', dark);
  }

  private read(): 'light' | 'dark' | null {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved === 'light' || saved === 'dark') return saved;
      const mobileSaved = localStorage.getItem(mobileStorageKey);
      if (mobileSaved === 'true') return 'dark';
      if (mobileSaved === 'false') return 'light';
      return null;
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
