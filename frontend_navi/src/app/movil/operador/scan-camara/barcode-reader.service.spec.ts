import { afterEach, describe, expect, it, vi } from 'vitest';
import { BarcodeReaderService, containerCodeFromBarcode } from './barcode-reader.service';

describe('containerCodeFromBarcode', () => {
  it('acepta el código solo, con o sin #', () => {
    expect(containerCodeFromBarcode('MSCU1234567')).toBe('MSCU1234567');
    expect(containerCodeFromBarcode(' #cn-9823 ')).toBe('CN-9823');
  });

  it('lee el código desde una URL o un JSON', () => {
    expect(containerCodeFromBarcode('https://naviport.ec/rastreo?contenedor=CN-7741')).toBe('CN-7741');
    expect(containerCodeFromBarcode('{"codigoContenedor":"#DEMO-CARGA-068"}')).toBe('DEMO-CARGA-068');
  });

  it('encuentra un código ISO 6346 dentro de un texto', () => {
    expect(containerCodeFromBarcode('Contenedor MSCU 123456 7 sellado')).toBe('MSCU1234567');
  });

  it('descarta lo que no es un código', () => {
    expect(containerCodeFromBarcode('')).toBeNull();
    expect(containerCodeFromBarcode('https://naviport.ec/ayuda')).toBeNull();
    expect(containerCodeFromBarcode('{"otro":1}')).toBeNull();
    expect(containerCodeFromBarcode('hola mundo, esto no es un código')).toBeNull();
  });
});

describe('BarcodeReaderService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function readyVideo(): HTMLVideoElement {
    const video = document.createElement('video');
    Object.defineProperty(video, 'readyState', { value: 4 });
    return video;
  }

  it('indica que no hay lector cuando faltan el detector nativo y el respaldo', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    const reader = new BarcodeReaderService();
    reader.loadFallback = async () => null;
    expect(await reader.start(document.createElement('video'), () => undefined)).toBe(false);
    expect(reader.supported()).toBe(false);
  });

  it('usa el respaldo cuando el navegador no trae BarcodeDetector, y lo carga una sola vez', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    const reader = new BarcodeReaderService();
    const loadFallback = vi.fn(async () => async () => ['https://naviport.ec/c?contenedor=CN-9823']);
    reader.loadFallback = loadFallback;
    const onCode = vi.fn();
    expect(await reader.start(readyVideo(), onCode)).toBe(true);
    await vi.waitFor(() => expect(onCode).toHaveBeenCalledWith('CN-9823', 'https://naviport.ec/c?contenedor=CN-9823'));
    await reader.start(readyVideo(), onCode);
    expect(loadFallback).toHaveBeenCalledTimes(1);
    reader.stop();
  });

  it('no empieza a leer si se detuvo mientras se cargaba el lector', async () => {
    vi.stubGlobal('BarcodeDetector', undefined);
    const reader = new BarcodeReaderService();
    let finishLoading: (lector: () => Promise<string[]>) => void = () => undefined;
    reader.loadFallback = vi.fn(() => new Promise<() => Promise<string[]>>((resolve) => { finishLoading = resolve; }));
    const started = reader.start(readyVideo(), () => undefined);
    await vi.waitFor(() => expect(reader.loadFallback).toHaveBeenCalled());
    reader.stop();
    finishLoading(async () => []);
    expect(await started).toBe(false);
    expect(reader.reading()).toBe(false);
  });

  it('entrega el primer código de contenedor y deja de leer', async () => {
    const detect = vi.fn().mockResolvedValue([{ rawValue: 'texto', format: 'qr_code' }, { rawValue: 'MSCU1234567', format: 'qr_code' }]);
    class FakeDetector {
      static getSupportedFormats = async () => ['qr_code', 'code_128'];
      detect = detect;
    }
    vi.stubGlobal('BarcodeDetector', FakeDetector);
    const reader = new BarcodeReaderService();
    const onCode = vi.fn();
    expect(await reader.start(readyVideo(), onCode)).toBe(true);
    await vi.waitFor(() => expect(onCode).toHaveBeenCalledWith('MSCU1234567', 'MSCU1234567'));
    expect(reader.reading()).toBe(false);
  });
});
