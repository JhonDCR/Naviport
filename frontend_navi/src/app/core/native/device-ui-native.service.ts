import { Injectable } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { Keyboard, KeyboardResize } from '@capacitor/keyboard';
import { StatusBar, Style } from '@capacitor/status-bar';

@Injectable({ providedIn: 'root' })
export class DeviceUiNativeService {
  private initialized = false;
  private backButtonHandle: PluginListenerHandle | null = null;
  private keyboardShowHandle: PluginListenerHandle | null = null;
  private keyboardHideHandle: PluginListenerHandle | null = null;

  async initialize(darkMode = false): Promise<void> {
    if (!Capacitor.isNativePlatform() || this.initialized) {
      return;
    }
    this.initialized = true;

    await this.syncStatusBar(darkMode);
    await this.configureKeyboard();
    await this.registerBackButtonHandler();
  }

  async syncStatusBar(darkMode: boolean): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      await StatusBar.setStyle({ style: darkMode ? Style.Dark : Style.Light });
      await StatusBar.setBackgroundColor({
        color: darkMode ? '#111827' : '#f3f6f8',
      }).catch(() => undefined);
    } catch {
      // StatusBar plugin may be unavailable on unsupported environments.
    }
  }

  async hideKeyboard(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      await Keyboard.hide();
    } catch {
      // Ignore keyboard dismissal errors when no input is focused.
    }
  }

  async dispose(): Promise<void> {
    await Promise.all([
      this.backButtonHandle?.remove().catch(() => undefined),
      this.keyboardShowHandle?.remove().catch(() => undefined),
      this.keyboardHideHandle?.remove().catch(() => undefined),
    ]);
    this.backButtonHandle = null;
    this.keyboardShowHandle = null;
    this.keyboardHideHandle = null;
    this.initialized = false;
  }

  private async configureKeyboard(): Promise<void> {
    try {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body }).catch(() => undefined);
      this.keyboardShowHandle = await Keyboard.addListener('keyboardWillShow', () => {
        document.body.classList.add('navi-keyboard-open');
      });
      this.keyboardHideHandle = await Keyboard.addListener('keyboardWillHide', () => {
        document.body.classList.remove('navi-keyboard-open');
      });
    } catch {
      // Keyboard plugin events are unavailable on web or restricted devices.
    }
  }

  private async registerBackButtonHandler(): Promise<void> {
    try {
      this.backButtonHandle = await App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) {
          window.history.back();
        } else {
          void App.minimizeApp();
        }
      });
    } catch {
      // App backButton listener is only supported on Android.
    }
  }
}
