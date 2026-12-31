import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebTheme } from './web-theme';

describe('WebTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('nav-web-dark', 'navi-dark');
    document.body.classList.remove('navi-dark');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('nav-web-dark', 'navi-dark');
    document.body.classList.remove('navi-dark');
  });

  it('sincroniza nav-web-dark, navi-dark y ambas claves de localStorage al alternar tema', () => {
    const theme = TestBed.inject(WebTheme);
    TestBed.flushEffects();

    expect(theme.dark()).toBe(false);
    expect(document.documentElement.classList.contains('nav-web-dark')).toBe(false);
    expect(document.documentElement.classList.contains('navi-dark')).toBe(false);

    theme.toggle();
    TestBed.flushEffects();

    expect(theme.dark()).toBe(true);
    expect(document.documentElement.classList.contains('nav-web-dark')).toBe(true);
    expect(document.documentElement.classList.contains('navi-dark')).toBe(true);
    expect(document.body.classList.contains('navi-dark')).toBe(true);
    expect(localStorage.getItem('naviport.web-theme')).toBe('dark');
    expect(localStorage.getItem('naviport_dark_mode')).toBe('true');

    theme.toggle();
    TestBed.flushEffects();

    expect(theme.dark()).toBe(false);
    expect(document.documentElement.classList.contains('nav-web-dark')).toBe(false);
    expect(document.documentElement.classList.contains('navi-dark')).toBe(false);
    expect(localStorage.getItem('naviport.web-theme')).toBe('light');
    expect(localStorage.getItem('naviport_dark_mode')).toBe('false');
  });

  it('hereda el estado oscuro guardado por móvil cuando naviport.web-theme no existe', () => {
    localStorage.setItem('naviport_dark_mode', 'true');
    const theme = TestBed.inject(WebTheme);
    TestBed.flushEffects();

    expect(theme.dark()).toBe(true);
    expect(document.documentElement.classList.contains('nav-web-dark')).toBe(true);
    expect(document.documentElement.classList.contains('navi-dark')).toBe(true);
  });

  it('sin elección guardada se abre en claro aunque el sistema operativo esté en oscuro', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const theme = TestBed.inject(WebTheme);
    TestBed.flushEffects();

    expect(theme.dark()).toBe(false);
    expect(document.documentElement.classList.contains('navi-dark')).toBe(false);
    matchMedia.mockRestore();
  });
});
