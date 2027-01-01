import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { AlertasStore } from './alertas.store';
import { GerenteAlertNotificationComponent } from './gerente-alert-notification.component';

const cursorKey = 'naviport.alert-cursor:gerente@example.test';

describe('GerenteAlertNotificationComponent', () => {
  let fixture: ComponentFixture<GerenteAlertNotificationComponent>;
  let events: unknown[];
  let cursor: string;
  let active: unknown[];
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    sessionStorage.removeItem(cursorKey);
    localStorage.setItem('naviport.alert-sound', 'off');
    events = [];
    cursor = '1-0';
    active = [{ id: 'viaje_retrasado:V-1' }];
    fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = input.toString();
      const data = url.includes('eventos') ? { events, cursor } : url.includes('alertas-activas') ? active : [];
      return Promise.resolve({ ok: true, status: 200, json: async () => ({ data }) } as Response);
    });
    vi.stubGlobal('fetch', fetchMock);

    await TestBed.configureTestingModule({
      imports: [GerenteAlertNotificationComponent],
      providers: [
        provideRouter([]),
        {
          provide: WebSessionService,
          useValue: { session: signal({ accessToken: 't', usuario: { nombre: 'G', correo: 'gerente@example.test', rol: 'gerente' } }), expire: vi.fn() },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GerenteAlertNotificationComponent);
    await vi.waitFor(() => expect(sessionStorage.getItem(cursorKey)).toBe('1-0'));
    await vi.waitFor(() => expect(TestBed.inject(AlertasStore).open().length).toBe(1));
  });

  afterEach(() => {
    fixture.destroy();
    localStorage.removeItem('naviport.alert-sound');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('al entrar cuenta las pendientes sin interrumpir con un aviso', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('aside')).toBeNull();
  });

  it('avisa de una alerta nueva, consulta desde el último evento visto y se puede cerrar', async () => {
    events = [{ id: '2-0', reference: 'viaje_retrasado:V-2', state: 'nueva', at: '2026-11-28T15:01:00.000Z' }];
    cursor = '2-0';
    active = [{ id: 'viaje_retrasado:V-1' }, { id: 'viaje_retrasado:V-2' }];
    await fixture.componentInstance.refresh();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Viaje V-2 con retraso');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toContain('/gerente/alertas?alerta=');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('eventos?desde=1-0'))).toBe(true);
    expect(sessionStorage.getItem(cursorKey)).toBe('2-0');

    fixture.nativeElement.querySelector('[aria-label="Cerrar aviso"]').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('aside')).toBeNull();
  });
});
