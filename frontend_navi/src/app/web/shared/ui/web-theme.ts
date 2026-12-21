import { afterNextRender, computed, DestroyRef, Directive, effect, inject, Injectable, signal } from '@angular/core';
import { CLAVE_TEMA } from '../../../core/tema';

const storageKey = 'naviport.web-theme';
const mobileStorageKey = CLAVE_TEMA;

/**
 * Tema del panel web. Misma regla que la app (core/tema.ts): oscuro solo si se eligió en este dispositivo;
 * sin elección, claro. No sigue el tema del sistema operativo, para que el panel no se abra oscuro sin pedirlo.
 */
@Injectable({ providedIn: 'root' })
export class WebTheme {
  private readonly preference = signal(this.read());
  readonly dark = computed(() => this.preference() === 'dark');

  constructor() {
    const destroy = inject(DestroyRef);
    effect(() => {
      this.syncDocument(this.dark());
    });
    afterNextRender(() => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === storageKey || event.key === mobileStorageKey) {
          this.preference.set(this.read());
        }
      };
      window.addEventListener('storage', onStorage);
      destroy.onDestroy(() => window.removeEventListener('storage', onStorage));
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
