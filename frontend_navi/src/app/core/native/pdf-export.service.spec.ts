import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfExportService } from './pdf-export.service';

describe('PdfExportService', () => {
  let service: PdfExportService;
  const originalShare = navigator.share;
  const originalCanShare = navigator.canShare;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PdfExportService);
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: originalShare,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      writable: true,
      value: originalCanShare,
    });
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('downloads PDF via URL.createObjectURL on web', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-pdf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const result = await service.savePdf(blob, 'MAN-001', 'Manifiesto');

    expect(result).toBe('downloaded');
    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('uses navigator.share with a PDF File on native when canShare is supported', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const canShareSpy = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: shareSpy,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      writable: true,
      value: canShareSpy,
    });

    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const result = await service.savePdf(blob, 'COMP-2026.pdf', 'Comprobante');

    expect(result).toBe('shared');
    expect(canShareSpy).toHaveBeenCalledTimes(1);
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const payload = shareSpy.mock.calls[0][0] as ShareData;
    expect(payload.title).toBe('Comprobante');
    expect(payload.files?.[0]).toBeInstanceOf(File);
    expect(payload.files?.[0].name).toBe('COMP-2026.pdf');
    expect(payload.files?.[0].type).toBe('application/pdf');
  });

  it('falls back cleanly to data-URI opening on native when navigator.share is unavailable', async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const result = await service.savePdf(blob, 'fallback-doc');

    expect(result).toBe('opened');
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});
