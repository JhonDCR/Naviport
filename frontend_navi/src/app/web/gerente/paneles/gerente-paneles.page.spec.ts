import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import type { Board } from '../../shared/paneles/board-layout';
import { GerentePanelesPage } from './gerente-paneles.page';

describe('GerentePanelesPage', () => {
  let fixture: ComponentFixture<GerentePanelesPage>;
  let navigate: ReturnType<typeof vi.fn>;
  let expire: ReturnType<typeof vi.fn>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>(null);
    expire = vi.fn(() => true);
    navigate = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [GerentePanelesPage],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire } },
        { provide: Router, useValue: { navigate } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GerentePanelesPage);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the empty state when the server returns no assignments', () => {
    fixture.componentInstance.assignedBoards.set([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta aún no tiene paneles asignados.');
    expect(fixture.nativeElement.querySelector('app-board-widget')).toBeNull();
  });

  it('renders only the assigned board with date filters and no edit controls', () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [] };
    fixture.componentInstance.assignedBoards.set([board]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Operación asignada');
    expect(fixture.nativeElement.querySelectorAll('app-board-date-filter button[aria-haspopup="dialog"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('app-board-date-filter input[type="date"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-board-editor')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Este tablero no contiene visualizaciones.');

    fixture.componentInstance.dateRange.set({ from: '2026-11-20', to: '2026-11-10' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('expires session and redirects to /servicios when loadAssigned returns 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'No autorizado' }),
    } as Response));

    sessionSignal.set({
      accessToken: 'expired-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@naviport.ec', rol: 'gerente' },
    });
    fixture.detectChanges();

    await vi.waitFor(() => expect(expire).toHaveBeenCalledWith('expired-token'));
    expect(navigate).toHaveBeenCalledWith(['/servicios'], {
      queryParams: { acceso: 'login', destino: '/gerente/dashboard' },
      replaceUrl: true,
    });
  });

  it('expires session and redirects to /servicios when viajes returns 401', async () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [] };
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      if (url.includes('paneles/asignados')) {
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ data: [board] }) } as Response);
      }
      return Promise.resolve({ ok: false, status: 401, json: async () => ({ message: 'No autorizado' }) } as Response);
    }));

    sessionSignal.set({
      accessToken: 'expired-viajes-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@naviport.ec', rol: 'gerente' },
    });
    fixture.detectChanges();

    await vi.waitFor(() => expect(expire).toHaveBeenCalledWith('expired-viajes-token'));
    expect(navigate).toHaveBeenCalledWith(['/servicios'], {
      queryParams: { acceso: 'login', destino: '/gerente/dashboard' },
      replaceUrl: true,
    });
  });
});
