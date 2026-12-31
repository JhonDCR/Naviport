import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConexionService } from '../../core/conexion.service';
import { NaviportApiError, NaviportApiService } from '../../core/naviport-api.service';
import { InspeccionesPendientesService, PENDING_INSPECTIONS_KEY, RETRY_BASE_MS } from './inspecciones-pendientes.service';

const payload = { codigoContenedor: '#CN-9823', estadoSello: 'ok' as const, confianza: 100, observaciones: 'Sin novedad.' };

describe('InspeccionesPendientesService', () => {
  const online = signal(false);
  const api = {
    post: vi.fn(),
    getMobileUser: vi.fn(() => ({ id: 'op-1', rol: 'operador' })),
  };

  function create(): InspeccionesPendientesService {
    TestBed.configureTestingModule({
      providers: [
        { provide: NaviportApiService, useValue: api },
        { provide: ConexionService, useValue: { online } },
      ],
    });
    return TestBed.inject(InspeccionesPendientesService);
  }

  beforeEach(() => {
    localStorage.removeItem(PENDING_INSPECTIONS_KEY);
    online.set(false);
    api.post.mockReset();
    api.getMobileUser.mockReturnValue({ id: 'op-1', rol: 'operador' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('no duplica la misma inspección por un doble toque', () => {
    const queue = create();
    const first = queue.add(payload);
    const second = queue.add({ ...payload });
    expect(second?.id).toBe(first?.id);
    expect(queue.mine()).toHaveLength(1);
  });

  it('conserva el registro si el servidor falla (5xx) y reintenta con espera creciente', async () => {
    vi.useFakeTimers();
    online.set(true);
    const queue = create();
    api.post.mockRejectedValue(new NaviportApiError(503, 'Servicio no disponible'));
    queue.add(payload);
    TestBed.tick(); // con red, guardar dispara el envío
    await vi.advanceTimersByTimeAsync(0);
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(queue.mine()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(RETRY_BASE_MS);
    expect(api.post).toHaveBeenCalledTimes(2);
    // La segunda espera es el doble: a los 30 s todavía no reintenta.
    await vi.advanceTimersByTimeAsync(RETRY_BASE_MS);
    expect(api.post).toHaveBeenCalledTimes(2);
    api.post.mockResolvedValue({});
    await vi.advanceTimersByTimeAsync(RETRY_BASE_MS);
    expect(queue.mine()).toHaveLength(0);
  });

  it('guarda la inspección y la conserva entre aperturas', () => {
    const queue = create();
    queue.add(payload);
    expect(queue.mine()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(PENDING_INSPECTIONS_KEY) ?? '[]')).toHaveLength(1);
  });

  it('envía en orden y se detiene si vuelve a faltar la red', async () => {
    const queue = create();
    queue.add(payload);
    queue.add({ ...payload, codigoContenedor: '#CN-7741' });
    api.post.mockResolvedValueOnce({}).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await queue.flush();
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(queue.mine().map((item) => item.payload.codigoContenedor)).toEqual(['#CN-7741']);
    expect(queue.lastResult()).toEqual({ sent: 1, rejected: 0 });
  });

  it('sin red no reintenta en bucle: espera a que vuelva la conexión', async () => {
    const queue = create();
    queue.add(payload);
    api.post.mockRejectedValue(new TypeError('Failed to fetch'));
    online.set(true);
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(queue.mine()).toHaveLength(1);
  });

  it('descarta lo que el servidor rechaza y lo informa', async () => {
    const queue = create();
    queue.add(payload);
    api.post.mockRejectedValueOnce(new NaviportApiError(404, 'No existe la carga'));
    await queue.flush();
    expect(queue.mine()).toHaveLength(0);
    expect(queue.lastResult()).toEqual({ sent: 0, rejected: 1 });
  });

  it('no envía las inspecciones de otro operador', async () => {
    const queue = create();
    queue.add(payload);
    api.getMobileUser.mockReturnValue({ id: 'op-2', rol: 'operador' });
    expect(queue.mine()).toHaveLength(0);
    await queue.flush();
    expect(api.post).not.toHaveBeenCalled();
  });
});
