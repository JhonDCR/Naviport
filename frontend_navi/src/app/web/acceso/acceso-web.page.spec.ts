import { describe, expect, it } from 'vitest';
import { passwordValid } from './acceso-web.page';

describe('passwordValid', () => {
  it('al crear una cuenta pide 6 caracteres y un número', () => {
    expect(passwordValid('naviport', 'registro')).toBe(false);
    expect(passwordValid('nav12', 'registro')).toBe(false);
    expect(passwordValid('naviport1', 'registro')).toBe(true);
  });

  it('al iniciar sesión solo pide 6 caracteres, para no bloquear cuentas existentes', () => {
    expect(passwordValid('naviport', 'login')).toBe(true);
    expect(passwordValid('nav12', 'login')).toBe(false);
  });
});
