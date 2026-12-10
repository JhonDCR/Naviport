import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSessionService } from '../../acceso/web-session.service';
import { QuotesPage } from './quotes.page';

const pendingQuote = {
  _id: '672f0b9f91a24d0012ab34ce',
  clienteNombre: 'Importadora Pacífico',
  origen: 'Shanghái',
  destino: 'Guayaquil',
  tipo: 'seco',
  cantidad: 2,
  estado: 'pendiente' as const,
  createdAt: '2026-12-01T12:00:00.000Z',
};

describe('QuotesPage', () => {
  let fixture: ComponentFixture<QuotesPage>;
  let sessionSignal: ReturnType<typeof signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>>;

  beforeEach(async () => {
    sessionSignal = signal<{ accessToken: string; usuario: { nombre: string; correo: string; rol: string } } | null>({
      accessToken: 'admin-token',
      usuario: { nombre: 'Admin', correo: 'admin@naviport.ec', rol: 'admin' },
    });

    await TestBed.configureTestingModule({
      imports: [QuotesPage],
      providers: [
        { provide: WebSessionService, useValue: { session: sessionSignal.asReadonly(), expire: vi.fn(() => true) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            snapshot: { queryParamMap: convertToParamMap({}), data: { quoteRole: 'admin' } },
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('conserva el mensaje de error 409 después de recargar el listado y lo limpia en recarga manual', async () => {
    let listCalls = 0;
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'PATCH' && url.includes('/decision')) {
        return Promise.resolve({
          ok: false,
          status: 409,
          json: async () => ({ message: 'Conflicto de concurrencia' }),
        } as Response);
      }
      listCalls += 1;
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          data: [listCalls === 1 ? pendingQuote : { ...pendingQuote, estado: 'aprobada', montoUSD: 4200 }],
        }),
      } as Response);
    }));

    fixture = TestBed.createComponent(QuotesPage);
    fixture.detectChanges();

    await vi.waitFor(() => expect(fixture.componentInstance.loading()).toBe(false));
    expect(listCalls).toBe(1);

    fixture.componentInstance.startDecision(pendingQuote._id, 'aprobada');
    const form = document.createElement('form');
    form.innerHTML = '<input name="monto" value="4200"><textarea name="mensaje">Tarifa confirmada</textarea>';

    await fixture.componentInstance.submitDecision(form);
    fixture.detectChanges();

    await vi.waitFor(() => expect(listCalls).toBe(2));
    await vi.waitFor(() => expect(fixture.componentInstance.loading()).toBe(false));

    expect(fixture.componentInstance.error()).toBe('Otra sesión ya registró una decisión. Consulta el estado actualizado.');
    expect(fixture.componentInstance.quotes()[0].estado).toBe('aprobada');

    fixture.componentInstance.reload();
    fixture.detectChanges();
    await vi.waitFor(() => expect(listCalls).toBe(3));
    expect(fixture.componentInstance.error()).toBe('');
  });
});
