import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { GerenteInicioPage } from './gerente-inicio.page';

const trip = (codigo: string, llegadaEstimada: string) => ({
  codigo, estado: 'en_ruta', buqueId: { nombre: 'Buque ' + codigo }, fechas: { llegadaEstimada },
});
const replies: Record<string, unknown> = {
  'kpis/resumen': { buquesActivos: 1, totalBuques: 2, incidentesPendientes: 0, toneladasPorMes: [], enviosYAlertasRecientes: [] },
  'kpis/alertas-activas': [{ id: 'viaje_retrasado:V-1' }],
  viajes: [trip('V-1', '2020-01-01T00:00:00Z'), trip('V-2', '2020-01-02T00:00:00Z'), trip('V-3', '2999-01-01T00:00:00Z')],
};

describe('GerenteInicioPage', () => {
  let fixture: ComponentFixture<GerenteInicioPage>;

  beforeEach(async () => {
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      const path = Object.keys(replies).find(key => url.endsWith('/' + key));
      const failed = url.endsWith('/soporte');
      return Promise.resolve({ ok: !failed, status: failed ? 500 : 200, json: async () => ({ data: path ? replies[path] : [] }) } as Response);
    }));
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    vi.stubGlobal('ResizeObserver', class { observe(): void { return; } disconnect(): void { return; } });
    await TestBed.configureTestingModule({
      imports: [GerenteInicioPage],
      providers: [
        provideRouter([]),
        {
          provide: WebSessionService,
          useValue: { session: signal({ accessToken: 't', usuario: { nombre: 'G', correo: 'g@example.test', rol: 'gerente' } }), expire: vi.fn() },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GerenteInicioPage);
    TestBed.tick();
    await vi.waitFor(() => expect(fixture.componentInstance.attention().length).toBe(2));
  });

  afterEach(() => {
    fixture.destroy();
    vi.unstubAllGlobals();
  });

  it('reúne lo pendiente sin repetir el viaje que ya tiene alerta', () => {
    const [alert, overdue] = fixture.componentInstance.attention();
    expect(alert).toMatchObject({ tone: 'danger', title: 'Viaje V-1 con retraso', path: '/gerente/alertas' });
    expect(overdue).toMatchObject({ title: '1 viaje superó su llegada prevista', detail: 'Buque V-2' });
  });

  it('muestra la operación aunque falle una consulta secundaria', () => {
    expect(fixture.componentInstance.openTickets()).toBeNull();
    expect(fixture.componentInstance.error()).toBe('');
    expect(fixture.componentInstance.active().length).toBe(3);
  });
});
