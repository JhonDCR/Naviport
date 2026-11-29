import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { GerenteAlertNotificationComponent } from './gerente-alert-notification.component';

const initialIncident = {
  id: '1-0',
  reference: 'incidente:#AL-204',
  state: 'nueva',
  at: '2026-11-28T15:00:00.000Z',
};

function jsonResponse(events: unknown[], cursor = '1-0'): Response {
  return {
    ok: true,
    status: 200,
    json: async () => ({ data: { events, cursor } }),
  } as Response;
}

describe('GerenteAlertNotificationComponent', () => {
  let fixture: ComponentFixture<GerenteAlertNotificationComponent>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    sessionStorage.removeItem('naviport.alert-cursor:gerente@example.test');
    const session = signal({
      accessToken: 'manager-token',
      usuario: { nombre: 'Gerente', correo: 'gerente@example.test', rol: 'gerente' },
    });
    fetchMock = vi.fn().mockResolvedValue(jsonResponse([initialIncident]));
    vi.stubGlobal('fetch', fetchMock);

    await TestBed.configureTestingModule({
      imports: [GerenteAlertNotificationComponent],
      providers: [
        provideRouter([]),
        { provide: WebSessionService, useValue: { session, expire: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GerenteAlertNotificationComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the latest alert and links to its workspace', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.alert()?.referencia).toBe('#AL-204'));
    fixture.detectChanges();

    const summary = fixture.nativeElement.querySelector('.manager-alert-toast__summary') as HTMLButtonElement;
    summary.click();
    fixture.detectChanges();

    expect(summary.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Ver alertas operativas');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toContain('/gerente/alertas');
  });

  it('notifies when the API reports a new incident', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.alert()?.referencia).toBe('#AL-204'));
    fetchMock.mockResolvedValueOnce(jsonResponse([
      { ...initialIncident, id: '2-0', reference: 'incidente:#AL-205', at: '2026-11-28T15:01:00.000Z' },
    ], '2-0'));

    await fixture.componentInstance.refreshAlerts();
    fixture.detectChanges();

    expect(fixture.componentInstance.alert()?.referencia).toBe('#AL-205');
    expect(fixture.componentInstance.isNew()).toBe(true);
    expect(fetchMock.mock.calls.at(-1)?.[0]).toContain('eventos?desde=1-0');
    expect(sessionStorage.getItem('naviport.alert-cursor:gerente@example.test')).toBe('2-0');
  });

  it('dismisses the floating notification', async () => {
    await vi.waitFor(() => expect(fixture.componentInstance.alert()?.referencia).toBe('#AL-204'));
    fixture.detectChanges();
    const close = fixture.nativeElement.querySelector('[aria-label="Cerrar notificación"]') as HTMLButtonElement;
    close.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.manager-alert-toast')).toBeNull();
  });
});
