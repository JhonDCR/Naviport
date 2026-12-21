import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroduccionPage } from './introduccion.page';

describe('IntroduccionPage: deslizar para comenzar', () => {
  let page: IntroduccionPage;
  const slider = document.createElement('button');
  const thumb = document.createElement('span');
  thumb.className = 'slider-thumb';
  slider.appendChild(thumb);
  slider.setPointerCapture = () => undefined;
  // Riel de 334 px: el pulgar recorre 334 − 64 = 270 px.
  slider.getBoundingClientRect = () => ({ left: 0, width: 334, top: 0, height: 64 }) as DOMRect;

  const pointer = (clientX: number) =>
    ({ button: 0, pointerId: 1, clientX, target: thumb, currentTarget: slider }) as unknown as PointerEvent;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    page = TestBed.runInInjectionContext(() => new IntroduccionPage());
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('al completar el gesto deja el pulgar en el extremo y no lo reinicia al perder la captura', () => {
    page.onSliderPointerDown(pointer(32));
    page.onSliderPointerMove(pointer(32 + 270 * 0.92));
    page.onSliderPointerUp(pointer(32 + 270 * 0.92));
    // El navegador envía lostpointercapture justo después de soltar.
    page.onSliderPointerCancel();
    expect(page.dragProgress()).toBe(1);
    expect(page.dragOffset()).toBe(270);
  });

  it('si no llega al final, vuelve al inicio', () => {
    page.onSliderPointerDown(pointer(32));
    page.onSliderPointerUp(pointer(32 + 270 * 0.5));
    expect(page.dragProgress()).toBe(0);
    expect(page.dragOffset()).toBe(0);
  });

  it('no navega sola aunque haya una sesión móvil verificada guardada (p. ej. al recargar un emulador)', () => {
    localStorage.setItem('naviport_access_token', 'e30.eyJleHAiOjk5OTk5OTk5OTl9.firma');
    localStorage.setItem('naviport_usuario', JSON.stringify({ id: 'c1', rol: 'cliente', nombre: 'Gary' }));
    localStorage.setItem('naviport_sesion_verificada', 'e30.eyJleHAiOjk5OTk5OTk5OTl9.firma'.slice(-24));
    const navigate = vi.mocked(TestBed.inject(Router).navigateByUrl);
    navigate.mockClear();
    const fresh = TestBed.runInInjectionContext(() => new IntroduccionPage());
    expect(fresh).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
    localStorage.clear();
  });
});
