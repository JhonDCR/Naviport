import { describe, expect, it } from 'vitest';
import { avisoBuque, avisoCarga, avisoMantenimiento, avisoViaje } from './en-curso';

describe('avisos antes de editar', () => {
  it('avisa cuando el registro ya está en marcha o terminado', () => {
    expect(avisoViaje({ estado: 'en_ruta' })).toContain('en ruta');
    expect(avisoViaje({ estado: 'finalizado' })).toContain('reportes');
    expect(avisoBuque({ estadoOperativo: 'en_ruta' })).toContain('navegando');
    expect(avisoCarga({ viajeId: { estado: 'retrasado' } })).toContain('en camino');
    expect(avisoMantenimiento({ estado: 'completado' })).not.toBe('');
  });

  it('no avisa si todavía no empieza', () => {
    expect(avisoViaje({ estado: 'programado' })).toBe('');
    expect(avisoBuque({ estadoOperativo: 'en_puerto' })).toBe('');
    expect(avisoCarga({ viajeId: 'sin-datos' })).toBe('');
    expect(avisoMantenimiento({ estado: 'pendiente' })).toBe('');
  });
});
