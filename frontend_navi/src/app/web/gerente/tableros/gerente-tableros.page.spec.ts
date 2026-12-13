import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { makeWidget, type Board } from '../../shared/paneles/board-layout';
import { boardPreview, GerenteTablerosPage } from './gerente-tableros.page';

describe('GerenteTablerosPage', () => {
  let fixture: ComponentFixture<GerenteTablerosPage>;
  let query: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let navigate: ReturnType<typeof vi.fn>;
  let expire: ReturnType<typeof vi.fn>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(async () => {
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>(null);
    expire = vi.fn(() => true);
    query = new BehaviorSubject(convertToParamMap({}));
    navigate = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [GerenteTablerosPage],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire } },
        { provide: Router, useValue: { navigate } },
        { provide: ActivatedRoute, useValue: { queryParamMap: query, snapshot: { queryParamMap: query.value } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GerenteTablerosPage);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('muestra el estado vacío cuando el servidor no devuelve asignaciones', () => {
    fixture.componentInstance.assignedBoards.set([]);
    fixture.detectChanges();
    expect(text()).toContain('Aún no tienes tableros asignados');
    expect(fixture.nativeElement.querySelector('app-board-grid')).toBeNull();
  });

  it('muestra los tableros en tarjetas, avisa y abre uno con filtros y sin controles de edición', async () => {
    const board: Board = { id: 'assigned', name: 'Operación asignada', template: 'empty', widgets: [makeWidget('kpi', 'trips')] };
    fixture.componentInstance.assignedBoards.set([board]);
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();
    expect(text()).toContain('Operación asignada');
    expect(fixture.nativeElement.querySelector('app-board-grid')).toBeNull();

    const notice = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    notice.showModal = vi.fn();
    notice.close = vi.fn();
    (fixture.nativeElement.querySelector('.card button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(notice.showModal).toHaveBeenCalledOnce();
    expect(notice.textContent).toContain('el menú lateral se minimizará');
    await fixture.componentInstance.view(false);
    expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ queryParams: { tablero: 'assigned' } }));

    query.next(convertToParamMap({ tablero: 'assigned' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('app-board-date-filter button[aria-haspopup="dialog"]').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.tile-remove')).toBeNull();

    fixture.componentInstance.filters.range.set({ from: '2026-11-20', to: '2026-11-10' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-board-grid [role="alert"]')).not.toBeNull();
  });

  it('usa el mismo título que el editor y respeta la altura de cada visualización', () => {
    const group = { ...makeWidget('kpi', 'trips'), kpiVariant: 'group' as const, height: 'tall' as const };
    fixture.componentInstance.assignedBoards.set([{ id: 'b', name: 'KPI', template: 'empty', widgets: [group] }]);
    query.next(convertToParamMap({ tablero: 'b' }));
    fixture.componentInstance.trips.set([]);
    fixture.detectChanges();

    const tile = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-widget]');
    expect(tile?.querySelector('h3')?.textContent).toBe('Grupo de tarjetas');
    expect(tile?.dataset['height']).toBe('tall');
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
      queryParams: { acceso: 'login', destino: '/gerente/tableros' },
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
      queryParams: { acceso: 'login', destino: '/gerente/tableros' },
      replaceUrl: true,
    });
  });
});

describe('boardPreview', () => {
  it('toma solo las visualizaciones que caben en dos filas de la miniatura', () => {
    const widgets = [makeWidget('kpi', 'trips', 3), makeWidget('area', 'tonnes', 8), makeWidget('kpi', 'tonnes', 3),
      makeWidget('bar', 'routes', 6), makeWidget('donut', 'states', 6), makeWidget('kpi', 'ontime', 3)];
    const board: Board = { id: 'b', name: 'Operación', template: 'operation', widgets };
    expect(boardPreview(board)).toEqual(widgets.slice(0, 5));
  });
});
