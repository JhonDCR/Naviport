import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

@Injectable({ providedIn: 'root' })
export class HapticsNativeService {
  async impactLight(): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // Haptics may be unavailable on some emulators or devices.
    }
  }

  async notifySuccess(): Promise<void> {
    await this.notify(NotificationType.Success);
  }

  async notifyWarning(): Promise<void> {
    await this.notify(NotificationType.Warning);
  }

  async notifyError(): Promise<void> {
    await this.notify(NotificationType.Error);
  }

  private async notify(type: NotificationType): Promise<void> {
    if (!Capacitor.isNativePlatform()) {
      return;
    }
    try {
      await Haptics.notification({ type });
    } catch {
      // Haptics may be unavailable on some emulators or devices.
    }
  }
}
