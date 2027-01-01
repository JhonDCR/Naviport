import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { gerenteShipEdit, shipEdit } from './operation-edit';
import { OperationListComponent } from './operation-list.component';
import { fleetSource } from './operation-sources';

const sampleShips = [
  {
    _id: 'ship-1',
    nombre: 'MSC Gülsün',
    imo: 'IMO-9839430',
    tipo: 'Portacontenedores',
    bandera: 'Panamá',
    capacidadToneladas: 52000,
    capitan: 'Luis Andrade',
    estado: 'activo',
    estadoOperativo: 'en_puerto',
  },
];

describe('OperationListComponent', () => {
  let fixture: ComponentFixture<OperationListComponent>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { id: string; nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal ??= vi.fn();
      HTMLDialogElement.prototype.close ??= vi.fn();
    }
    sessionSignal = signal<{ accessToken: string; usuario: { id: string; nombre: string; correo: string; rol: string } } | null>({
      accessToken: 'gerente-token',
      usuario: { id: 'u-gerente', nombre: 'Gerente', correo: 'gerente@naviport.ec', rol: 'gerente' },
    });

    await TestBed.configureTestingModule({
      imports: [OperationListComponent],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire: vi.fn(() => true) } },
        { provide: Router, useValue: { url: '/gerente/flota', navigate: vi.fn().mockResolvedValue(true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('permite al gerente editar el estado de un buque sin exponer creación ni eliminación', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'PATCH' && url.endsWith('/buques/ship-1')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ data: { ...sampleShips[0], estado: 'mantenimiento', estadoOperativo: 'mantenimiento' } }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ data: sampleShips }),
      } as Response);
    });
    vi.stubGlobal('fetch', fetchMock);

    fixture = TestBed.createComponent(OperationListComponent);
    fixture.componentRef.setInput('source', fleetSource);
    fixture.componentRef.setInput('role', 'gerente');
    fixture.componentRef.setInput('management', gerenteShipEdit);
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.state().kind).toBe('ready'));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).not.toContain('Agregar buque');
    expect(host.querySelector('[data-action="delete"]')).toBeNull();
    expect(host.querySelector('[data-action="edit"]')?.getAttribute('aria-label')).toContain('Cambiar estado');

    fixture.componentInstance.open('create');
    expect(fixture.componentInstance.editor()).toBeNull();

    const row = fixture.componentInstance.filtered()[0];
    const refreshedSpy = vi.fn();
    fixture.componentInstance.refreshed.subscribe(refreshedSpy);

    fixture.componentInstance.open('edit', row);
    expect(fixture.componentInstance.fields().map(field => field.key)).toEqual(['estado', 'estadoOperativo']);

    fixture.componentInstance.change('estado', 'mantenimiento');
    fixture.componentInstance.change('estadoOperativo', 'mantenimiento');
    await fixture.componentInstance.submit();

    const patchCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(patchCall).toBeDefined();
    expect(String(patchCall?.[0])).toContain('/buques/ship-1');
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
      estado: 'mantenimiento',
      estadoOperativo: 'mantenimiento',
    });
    expect(refreshedSpy).toHaveBeenCalledTimes(1);
  });

  it('mantiene acciones completas de creación, edición y eliminación para admin', async () => {
    sessionSignal.set({
      accessToken: 'admin-token',
      usuario: { id: 'u-admin', nombre: 'Admin', correo: 'admin@naviport.ec', rol: 'admin' },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: sampleShips }),
    } as Response));

    fixture = TestBed.createComponent(OperationListComponent);
    fixture.componentRef.setInput('source', fleetSource);
    fixture.componentRef.setInput('role', 'admin');
    fixture.componentRef.setInput('management', shipEdit);
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.state().kind).toBe('ready'));
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Agregar buque');
    expect(host.querySelector('[data-action="edit"]')?.getAttribute('aria-label')).toContain('Editar');
    expect(host.querySelector('[data-action="delete"]')?.getAttribute('aria-label')).toContain('Eliminar');
  });
});
