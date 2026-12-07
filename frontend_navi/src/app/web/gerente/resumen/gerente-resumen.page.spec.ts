import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import type { Trip } from '../../shared/paneles/board-data';
import { GerenteResumenPage } from './gerente-resumen.page';

const emptySummary = {
  buquesActivos: 1,
  totalBuques: 2,
  incidentesPendientes: 0,
  toneladasPorMes: [],
  distribucionEstadoViajes: {
    en_ruta: 2,
    programado: 1,
    finalizado: 2,
    retrasado: 1,
  },
  enviosYAlertasRecientes: [],
};

describe('GerenteResumenPage', () => {
  let fixture: ComponentFixture<GerenteResumenPage>;
  const now = Date.UTC(2026, 5, 15, 12, 0, 0);

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);

    const session = signal({
      accessToken: 'manager-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@example.test', rol: 'gerente' },
    });

    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      const data = url.includes('kpis/resumen') ? emptySummary : [];
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data }),
      } as Response);
    }));

    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    vi.stubGlobal('ResizeObserver', class {
      constructor(_callback: ResizeObserverCallback) {}
      observe(): void {}
      disconnect(): void {}
    });

    await TestBed.configureTestingModule({
      imports: [GerenteResumenPage],
      providers: [
        provideRouter([]),
        { provide: WebSessionService, useValue: { session, expire: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GerenteResumenPage);
    fixture.detectChanges();
    await vi.waitFor(() => expect(fixture.componentInstance.summary()).not.toBeNull());
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows operational punctuality empty state when there are no started trips', () => {
    fixture.componentInstance.trips.set([
      {
        codigo: 'V-P',
        estado: 'programado',
        fechas: { salida: '2026-06-20T10:00:00Z', llegadaEstimada: '2026-06-25T10:00:00Z' },
      },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance.onTime()).toEqual({ count: 0, total: 0, rate: null });
    expect(fixture.nativeElement.textContent).toContain('Puntualidad operativa');
    expect(fixture.nativeElement.textContent).toContain('Sin viajes iniciados');
  });

  it('evaluates onTime across all started trips with the same rules as board-data', () => {
    const trips: Trip[] = [
      { codigo: 'V-1', estado: 'programado' },
      { codigo: 'V-2', estado: 'retrasado' },
      {
        codigo: 'V-3',
        estado: 'finalizado',
        fechas: { salida: '2026-06-01T10:00:00Z', llegadaEstimada: '2026-06-10T10:00:00Z', llegadaReal: '2026-06-09T10:00:00Z' },
      },
      {
        codigo: 'V-4',
        estado: 'finalizado',
        fechas: { salida: '2026-06-01T10:00:00Z', llegadaEstimada: '2026-06-10T10:00:00Z', llegadaReal: '2026-06-12T10:00:00Z' },
      },
      {
        codigo: 'V-5',
        estado: 'en_ruta',
        fechas: { salida: '2026-06-10T10:00:00Z', llegadaEstimada: '2026-06-20T10:00:00Z' },
      },
      {
        codigo: 'V-6',
        estado: 'en_ruta',
        fechas: { salida: '2026-06-10T10:00:00Z', llegadaEstimada: '2026-06-14T10:00:00Z' },
      },
    ];

    fixture.componentInstance.trips.set(trips);
    fixture.detectChanges();

    expect(fixture.componentInstance.onTime()).toEqual({ count: 2, total: 5, rate: 40 });
    expect(fixture.nativeElement.textContent).toContain('Puntualidad operativa');
    expect(fixture.nativeElement.textContent).toContain('2 de 5 viajes en plazo');
  });
});
