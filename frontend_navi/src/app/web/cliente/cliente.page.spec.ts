import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../acceso/web-session.service';
import { ClientePage } from './cliente.page';

describe('ClientePage', () => {
  let fixture: ComponentFixture<ClientePage>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    vi.stubGlobal('ResizeObserver', class {
      observe(): void { /* noop */ }
      unobserve(): void { /* noop */ }
      disconnect(): void { /* noop */ }
    });
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>({
      accessToken: 'client-token',
      usuario: { nombre: 'Cliente Demo', correo: 'cliente@naviport.ec', rol: 'cliente' },
    });

    await TestBed.configureTestingModule({
      imports: [ClientePage],
      providers: [
        provideRouter([]),
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire: vi.fn(() => true) } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('muestra el resumen disponible con aviso no bloqueante si falla una consulta secundaria', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/cargas/resumen-cliente')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            data: { totalContenedores: 4, enCurso: 2, completados: 2, cargaDestacada: null },
          }),
        } as Response);
      }
      if (url.endsWith('/cargas/notificaciones')) {
        return Promise.resolve({
          ok: false,
          status: 500,
          json: async () => ({ message: 'Error temporal' }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      } as Response);
    }));

    fixture = TestBed.createComponent(ClientePage);
    fixture.componentRef.setInput('seccion', 'resumen');
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.vista()?.tipo).toBe('resumen'));
    fixture.detectChanges();

    expect(fixture.componentInstance.error()).toBe('');
    expect(fixture.componentInstance.partialWarning()).toContain('notificaciones');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('notificaciones');
  });

  it('muestra error bloqueante si falla la consulta principal de resumen-cliente', async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/cargas/resumen-cliente')) {
        return Promise.resolve({
          ok: false,
          status: 503,
          json: async () => ({ message: 'Servicio no disponible' }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      } as Response);
    }));

    const router = TestBed.inject(Router);
    expect(router).toBeDefined();

    fixture = TestBed.createComponent(ClientePage);
    fixture.componentRef.setInput('seccion', 'resumen');
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.error()).not.toBe(''));
    expect(fixture.componentInstance.vista()).toBeNull();
  });
});
