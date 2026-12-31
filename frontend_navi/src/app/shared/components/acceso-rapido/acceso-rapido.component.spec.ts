import { describe, expect, it } from 'vitest';
import { cuentasDe } from './acceso-rapido.component';

describe('cuentasDe', () => {
  it('en la app móvil solo ofrece los roles móviles: Cliente y Operador', () => {
    expect(cuentasDe('movil').map((cuenta) => cuenta.code)).toEqual(['CLI', 'OPE']);
  });

  it('en la web mantiene Cliente, Administrador y Gerente, sin Operador', () => {
    expect(cuentasDe('web').map((cuenta) => cuenta.code)).toEqual(['CLI', 'ADM', 'GER']);
  });

  it('en producción (sin ACCESO_DEMO) no ofrece ninguna cuenta', () => {
    expect(cuentasDe('movil', null)).toEqual([]);
    expect(cuentasDe('web', null)).toEqual([]);
  });
});
