import { Injectable, signal } from '@angular/core';

export type CameraErrorKind = 'denied' | 'not-found' | 'busy' | 'insecure' | 'unsupported' | 'unknown';

/** Linterna: forma parte de las capacidades de cámara en Chrome Android, aunque no del tipo estándar. */
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };
type TorchConstraintSet = MediaTrackConstraintSet & { torch?: boolean };

export function cameraErrorKind(error: unknown): CameraErrorKind {
  const name = error instanceof DOMException || error instanceof Error ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return 'denied';
    case 'NotFoundError':
    case 'OverconstrainedError':
    case 'DevicesNotFoundError':
      return 'not-found';
    case 'NotReadableError':
    case 'AbortError':
    case 'TrackStartError':
      return 'busy';
    default:
      return 'unknown';
  }
}

export function cameraErrorMessage(kind: CameraErrorKind): string {
  switch (kind) {
    case 'denied':
      return 'No hay permiso para usar la cámara. Actívalo en los ajustes del navegador o de la app, o escribe el código.';
    case 'not-found':
      return 'No se encontró una cámara en este dispositivo. Elige una foto o escribe el código.';
    case 'busy':
      return 'La cámara está ocupada por otra app. Ciérrala e inténtalo de nuevo.';
    case 'insecure':
      return 'La cámara solo funciona en una conexión segura (https o localhost).';
    case 'unsupported':
      return 'Este navegador no permite usar la cámara en vivo. Toma una foto o escribe el código.';
    default:
      return 'No se pudo abrir la cámara. Inténtalo de nuevo o escribe el código.';
  }
}

/** Siguiente cámara de la lista, en ciclo; null si no hay a cuál cambiar. */
export function nextCameraId(deviceIds: string[], currentId: string | null): string | null {
  if (deviceIds.length < 2) return null;
  const index = currentId ? deviceIds.indexOf(currentId) : -1;
  return deviceIds[(index + 1) % deviceIds.length];
}

/**
 * Cámara en vivo con getUserMedia: sirve igual en el navegador y en el WebView de
 * Capacitor. Se crea por página para que el stream muera con ella.
 */
@Injectable()
export class LiveCameraService {
  readonly active = signal(false);
  readonly starting = signal(false);
  readonly error = signal<CameraErrorKind | null>(null);
  readonly canSwitch = signal(false);
  readonly torchSupported = signal(false);
  readonly torchOn = signal(false);

  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private deviceId: string | null = null;
  private session = 0;

  async start(video: HTMLVideoElement, deviceId?: string): Promise<boolean> {
    this.stop();
    const session = ++this.session;
    this.error.set(null);

    if (typeof window === 'undefined' || !window.isSecureContext) {
      this.error.set('insecure');
      return false;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      this.error.set('unsupported');
      return false;
    }

    this.starting.set(true);
    try {
      const stream = await this.pedirCamara(session, {
        audio: false,
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      // Si la vista se cerró mientras se pedía el permiso, no se deja la cámara encendida.
      if (session !== this.session) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }

      this.stream = stream;
      this.video = video;
      video.srcObject = stream;
      // Algunos navegadores tardan en resolver `play()`: con la imagen ya conectada no se espera más.
      await Promise.race([video.play(), new Promise((listo) => setTimeout(listo, 1_500))]);
      if (session !== this.session) return false;

      const track = stream.getVideoTracks()[0];
      this.deviceId = track?.getSettings().deviceId ?? null;
      const capabilities = (track?.getCapabilities?.() ?? {}) as TorchCapabilities;
      this.torchSupported.set(capabilities.torch === true);
      this.canSwitch.set((await this.videoInputIds()).length > 1);
      if (session !== this.session) return false;
      this.active.set(true);
      return true;
    } catch (error) {
      if (session === this.session) {
        this.stop();
        this.error.set(cameraErrorKind(error));
      }
      return false;
    } finally {
      if (session === this.session) this.starting.set(false);
    }
  }

  /** Recién apagada, la cámara puede seguir ocupada un instante: se reintenta una vez en lugar de mostrar el error. */
  private async pedirCamara(session: number, opciones: MediaStreamConstraints): Promise<MediaStream> {
    try {
      return await navigator.mediaDevices.getUserMedia(opciones);
    } catch (error) {
      if (cameraErrorKind(error) !== 'busy' || session !== this.session) throw error;
      await new Promise((listo) => setTimeout(listo, 400));
      if (session !== this.session) throw error;
      return navigator.mediaDevices.getUserMedia(opciones);
    }
  }

  async switchCamera(video: HTMLVideoElement): Promise<boolean> {
    const next = nextCameraId(await this.videoInputIds(), this.deviceId);
    return next ? this.start(video, next) : false;
  }

  async toggleTorch(): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || !this.torchSupported()) return false;
    const torch = !this.torchOn();
    try {
      await track.applyConstraints({ advanced: [{ torch } as TorchConstraintSet] });
      this.torchOn.set(torch);
      return true;
    } catch {
      this.torchSupported.set(false);
      return false;
    }
  }

  /** Fotograma actual como JPEG, listo para el OCR. */
  async captureFrame(): Promise<File | null> {
    const video = this.video;
    if (!video || !this.active() || !video.videoWidth) return null;
    const scale = Math.min(1, 1600 / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    return blob ? new File([blob], `contenedor-${Date.now()}.jpg`, { type: 'image/jpeg' }) : null;
  }

  /** Apaga todas las pistas: libera la cámara y el indicador del sistema. */
  stop(): void {
    this.session++;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }
    this.video = null;
    this.active.set(false);
    this.starting.set(false);
    this.torchOn.set(false);
    this.torchSupported.set(false);
  }

  private async videoInputIds(): Promise<string[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((device) => device.kind === 'videoinput' && device.deviceId).map((device) => device.deviceId);
    } catch {
      return [];
    }
  }
}
