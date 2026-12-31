import { inject, Injectable, InjectionToken } from '@angular/core';
import {
  Camera,
  type CameraPlugin,
  CameraResultType,
  CameraSource,
} from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';

export type CameraPluginAdapter = Pick<
  CameraPlugin,
  'checkPermissions' | 'requestPermissions' | 'getPhoto'
>;

export const CAMERA_PLUGIN = new InjectionToken<CameraPluginAdapter>('CAMERA_PLUGIN', {
  providedIn: 'root',
  factory: () => Camera,
});

@Injectable({ providedIn: 'root' })
export class CameraNativeService {
  private readonly camera = inject(CAMERA_PLUGIN);

  isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  async ensurePermissions(): Promise<boolean> {
    if (!this.isNative()) {
      return true;
    }

    const current = await this.camera.checkPermissions();
    if (current.camera === 'granted') {
      return true;
    }

    const requested = await this.camera.requestPermissions({ permissions: ['camera'] });
    return requested.camera === 'granted';
  }

  async capturePhoto(): Promise<File | null> {
    if (!this.isNative()) {
      return null;
    }

    const granted = await this.ensurePermissions();
    if (!granted) {
      throw new Error('Permiso de cámara denegado. Habilítalo en los ajustes del dispositivo.');
    }

    try {
      const photo = await this.camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Uri,
        quality: 85,
        allowEditing: false,
        saveToGallery: false,
      });

      if (!photo.webPath) {
        throw new Error('La cámara no devolvió la imagen.');
      }

      const response = await fetch(photo.webPath);
      if (!response.ok) {
        throw new Error('No se pudo leer la foto capturada.');
      }

      const blob = await response.blob();
      const extension = photo.format === 'png' ? 'png' : photo.format === 'webp' ? 'webp' : 'jpg';
      const type =
        blob.type ||
        (extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg');

      return new File([blob], `contenedor-${Date.now()}.${extension}`, { type });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/cancel/i.test(message)) {
        return null;
      }
      throw error;
    }
  }
}
