import { TestBed } from '@angular/core/testing';
import { cameraErrorKind, cameraErrorMessage, LiveCameraService, nextCameraId } from './live-camera.service';

describe('live camera helpers', () => {
  it('clasifica los errores de getUserMedia', () => {
    expect(cameraErrorKind(new DOMException('x', 'NotAllowedError'))).toBe('denied');
    expect(cameraErrorKind(new DOMException('x', 'NotFoundError'))).toBe('not-found');
    expect(cameraErrorKind(new DOMException('x', 'NotReadableError'))).toBe('busy');
    expect(cameraErrorKind('raro')).toBe('unknown');
    expect(cameraErrorMessage('denied')).toContain('permiso');
  });

  it('recorre las cámaras en ciclo', () => {
    expect(nextCameraId(['a'], 'a')).toBeNull();
    expect(nextCameraId(['a', 'b'], 'a')).toBe('b');
    expect(nextCameraId(['a', 'b'], 'b')).toBe('a');
    expect(nextCameraId(['a', 'b'], null)).toBe('a');
  });
});

describe('LiveCameraService', () => {
  const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
  let service: LiveCameraService;
  let video: HTMLVideoElement;
  const stopTrack = vi.fn();

  beforeEach(() => {
    stopTrack.mockReset();
    const track = { stop: stopTrack, getSettings: () => ({ deviceId: 'trasera' }), getCapabilities: () => ({ torch: true }) };
    const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'videoinput', deviceId: 'trasera' },
          { kind: 'videoinput', deviceId: 'frontal' },
        ]),
      },
    });
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
    video = document.createElement('video');
    vi.spyOn(video, 'play').mockResolvedValue(undefined);
    vi.spyOn(video, 'pause').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [LiveCameraService] });
    service = TestBed.inject(LiveCameraService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, 'isSecureContext');
    if (originalMediaDevices) Object.defineProperty(navigator, 'mediaDevices', originalMediaDevices);
    else Reflect.deleteProperty(navigator, 'mediaDevices');
  });

  it('pide la cámara trasera y detecta cambio de cámara y linterna', async () => {
    expect(await service.start(video)).toBe(true);
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ video: expect.objectContaining({ facingMode: { ideal: 'environment' } }) }),
    );
    expect(service.active()).toBe(true);
    expect(service.canSwitch()).toBe(true);
    expect(service.torchSupported()).toBe(true);
  });

  it('libera las pistas al cerrar', async () => {
    await service.start(video);
    service.stop();
    expect(stopTrack).toHaveBeenCalled();
    expect(service.active()).toBe(false);
    expect(video.srcObject).toBeNull();
  });

  it('apaga el stream si la vista se cerró mientras se pedía el permiso', async () => {
    const pending = service.start(video);
    service.stop();
    expect(await pending).toBe(false);
    expect(stopTrack).toHaveBeenCalled();
    expect(service.active()).toBe(false);
  });

  it('si la cámara aún estaba ocupada, la abre al segundo intento sin otro toque', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(new DOMException('no', 'NotReadableError'));
    expect(await service.start(video)).toBe(true);
    expect(service.error()).toBeNull();
  });

  it('informa el permiso denegado', async () => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(new DOMException('no', 'NotAllowedError'));
    expect(await service.start(video)).toBe(false);
    expect(service.error()).toBe('denied');
  });
});
