import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAMERA_PLUGIN,
  type CameraPluginAdapter,
  CameraNativeService,
} from './camera-native.service';

describe('CameraNativeService', () => {
  let service: CameraNativeService;
  let cameraMock: {
    checkPermissions: ReturnType<typeof vi.fn<CameraPluginAdapter['checkPermissions']>>;
    requestPermissions: ReturnType<typeof vi.fn<CameraPluginAdapter['requestPermissions']>>;
    getPhoto: ReturnType<typeof vi.fn<CameraPluginAdapter['getPhoto']>>;
  };

  beforeEach(() => {
    cameraMock = {
      checkPermissions: vi.fn<CameraPluginAdapter['checkPermissions']>(),
      requestPermissions: vi.fn<CameraPluginAdapter['requestPermissions']>(),
      getPhoto: vi.fn<CameraPluginAdapter['getPhoto']>(),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: CAMERA_PLUGIN, useValue: cameraMock }],
    });
    service = TestBed.inject(CameraNativeService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('returns true for ensurePermissions and null for capturePhoto on web', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);

    await expect(service.ensurePermissions()).resolves.toBe(true);
    await expect(service.capturePhoto()).resolves.toBeNull();
    expect(cameraMock.checkPermissions).not.toHaveBeenCalled();
  });

  it('checks and requests camera permissions on native platform', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    cameraMock.checkPermissions.mockResolvedValue({
      camera: 'prompt',
      photos: 'granted',
    });
    cameraMock.requestPermissions.mockResolvedValue({
      camera: 'granted',
      photos: 'granted',
    });

    await expect(service.ensurePermissions()).resolves.toBe(true);
    expect(cameraMock.checkPermissions).toHaveBeenCalledTimes(1);
    expect(cameraMock.requestPermissions).toHaveBeenCalledWith({ permissions: ['camera'] });
  });

  it('throws a Spanish error when camera permission is denied on native', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    cameraMock.checkPermissions.mockResolvedValue({
      camera: 'denied',
      photos: 'denied',
    });
    cameraMock.requestPermissions.mockResolvedValue({
      camera: 'denied',
      photos: 'denied',
    });

    await expect(service.capturePhoto()).rejects.toThrow(/Permiso de cámara denegado/i);
  });

  it('captures a native photo and returns a File instance', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    cameraMock.checkPermissions.mockResolvedValue({
      camera: 'granted',
      photos: 'granted',
    });
    cameraMock.getPhoto.mockResolvedValue({
      webPath: 'capacitor://localhost/_capacitor_file_/photo.png',
      format: 'png',
      saved: false,
    });
    const fakeBlob = new Blob(['fake-image-bytes'], { type: 'image/png' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      blob: async () => fakeBlob,
    } as Response);

    const file = await service.capturePhoto();
    expect(file).toBeInstanceOf(File);
    expect(file?.type).toBe('image/png');
    expect(file?.name.endsWith('.png')).toBe(true);
  });

  it('returns null when user cancels native camera capture', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    cameraMock.checkPermissions.mockResolvedValue({
      camera: 'granted',
      photos: 'granted',
    });
    cameraMock.getPhoto.mockRejectedValue(new Error('User cancelled photos app'));

    await expect(service.capturePhoto()).resolves.toBeNull();
  });
});
