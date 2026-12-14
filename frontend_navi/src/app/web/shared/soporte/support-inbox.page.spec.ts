import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { SupportInboxPage } from './support-inbox.page';

const sampleTickets = [
  {
    _id: 't1',
    codigo: 'SUP-101',
    tipo: 'agente_aduanas',
    asunto: 'Consulta de manifiesto',
    mensaje: 'Necesito validar el documento',
    estado: 'abierto',
    prioridad: 'alta',
    usuarioId: { nombre: 'Carlos Pérez', correo: 'carlos@naviport.ec' },
  },
  {
    _id: 't2',
    codigo: 'SUP-202',
    tipo: 'fallo_app',
    asunto: 'Error de escáner',
    mensaje: 'No carga la cámara',
    estado: 'resuelto',
    prioridad: 'media',
    usuarioId: { nombre: 'María López', correo: 'maria@naviport.ec' },
  },
];

describe('SupportInboxPage', () => {
  let fixture: ComponentFixture<SupportInboxPage>;
  let navigate: ReturnType<typeof vi.fn>;
  let expire: ReturnType<typeof vi.fn>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>({
      accessToken: 'support-token',
      usuario: { nombre: 'Admin', correo: 'admin@naviport.ec', rol: 'admin' },
    });
    expire = vi.fn(() => true);
    navigate = vi.fn().mockResolvedValue(true);

    await TestBed.configureTestingModule({
      imports: [SupportInboxPage],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire } },
        { provide: Router, useValue: { url: '/admin/soporte', navigate } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders skeleton while loading and filters tickets by search and state', async () => {
    let resolveFetch!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    })));

    fixture = TestBed.createComponent(SupportInboxPage);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-web-skeleton')).not.toBeNull();

    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({ data: sampleTickets }),
    } as Response);

    await vi.waitFor(() => expect(fixture.componentInstance.loading()).toBe(false));
    fixture.detectChanges();

    expect(fixture.componentInstance.filteredTickets().length).toBe(2);

    fixture.componentInstance.stateFilter.set('resuelto');
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredTickets().map((t) => t.codigo)).toEqual(['SUP-202']);

    fixture.componentInstance.stateFilter.set('todos');
    fixture.componentInstance.search.set('carlos');
    fixture.detectChanges();
    expect(fixture.componentInstance.filteredTickets().map((t) => t.codigo)).toEqual(['SUP-101']);
  });

  it('expires session and redirects to /servicios on 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'No autorizado' }),
    } as Response));

    fixture = TestBed.createComponent(SupportInboxPage);
    fixture.detectChanges();

    await vi.waitFor(() => expect(expire).toHaveBeenCalledWith('support-token'));
    expect(navigate).toHaveBeenCalledWith(['/servicios'], {
      queryParams: { acceso: 'login', destino: '/admin/soporte' },
      replaceUrl: true,
    });
  });

  it('aborts in-flight load request when component is destroyed', () => {
    let capturedSignal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      capturedSignal = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    }));

    fixture = TestBed.createComponent(SupportInboxPage);
    fixture.detectChanges();

    expect(capturedSignal?.aborted).toBe(false);
    fixture.destroy();
    expect(capturedSignal?.aborted).toBe(true);
  });
});
