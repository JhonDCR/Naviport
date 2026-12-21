import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAVE_TEMA, sembrarTemaDeCuenta, temaGuardado, temaInicial } from './tema';

function limpiar(): void {
  localStorage.clear();
  document.documentElement.classList.remove('navi-dark');
  document.body.classList.remove('navi-dark');
}

describe('tema', () => {
  beforeEach(limpiar);
  afterEach(() => {
    vi.useRealTimers();
    limpiar();
  });

  it('sin elección del dispositivo arranca en claro', () => {
    expect(temaGuardado()).toBeNull();
    expect(temaInicial()).toBe(false);
  });

  it('la cuenta siembra el tema solo si el dispositivo nunca eligió', async () => {
    expect(await sembrarTemaDeCuenta(async () => ({ preferencias: { modoOscuro: true } }))).toBe(true);
    expect(localStorage.getItem(CLAVE_TEMA)).toBe('true');
    expect(document.documentElement.classList.contains('navi-dark')).toBe(true);
  });

  it('la elección del dispositivo manda sobre la de la cuenta y ni siquiera la consulta', async () => {
    localStorage.setItem(CLAVE_TEMA, 'false');
    const leerPerfil = vi.fn(async () => ({ preferencias: { modoOscuro: true } }));
    expect(await sembrarTemaDeCuenta(leerPerfil)).toBeNull();
    expect(leerPerfil).not.toHaveBeenCalled();
    expect(document.documentElement.classList.contains('navi-dark')).toBe(false);
  });

  it('si el perfil falla, tarda o no trae la preferencia, se queda en claro sin guardar nada', async () => {
    expect(await sembrarTemaDeCuenta(async () => { throw new Error('sin red'); })).toBeNull();
    expect(await sembrarTemaDeCuenta(async () => ({}))).toBeNull();
    vi.useFakeTimers();
    const lento = sembrarTemaDeCuenta(() => new Promise(() => undefined), 1500);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await lento).toBeNull();
    expect(localStorage.getItem(CLAVE_TEMA)).toBeNull();
    expect(document.documentElement.classList.contains('navi-dark')).toBe(false);
  });
});
