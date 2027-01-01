import { describe, expect, it } from 'vitest';
import { auditAction, auditEvents, userNames } from './evento-auditoria';

const names = userNames([{ _id: 'u1', nombre: 'Ana Ruiz', correo: 'ana@naviport.com' }, { _id: 'u2', nombre: 'Luis Vera' }]);

describe('eventos de auditoría', () => {
  it('dice la acción en lenguaje natural', () => {
    expect(auditAction('CREAR_VIAJES')).toBe('Creó un viaje');
    expect(auditAction('GUARDAR_BORRADORES')).toBe('Guardó tableros');
    expect(auditAction('ALGO_NUEVO')).toBe('Algo nuevo');
  });

  it('pone el nombre de la cuenta y del usuario modificado, nunca identificadores', () => {
    const [changed, unknown] = auditEvents([
      { _id: '1', accion: 'ACTUALIZAR_USUARIO', entidad: 'usuarios', usuarioId: 'u1', entidadId: 'u2', fecha: '2026-12-09T15:30:00Z' },
      { _id: '2', accion: 'CREAR_VIAJES', entidad: 'viajes', usuarioId: '672f0b9f91a24d0012ab34ce', entidadId: 'x', fecha: '2026-12-08T15:30:00Z' },
    ], names);
    expect(changed).toMatchObject({ who: 'Ana Ruiz', detail: 'Luis Vera', section: 'Usuarios' });
    expect(unknown).toMatchObject({ who: 'Cuenta eliminada', detail: '' });
  });

  it('junta los repetidos seguidos y usa el día de Ecuador', () => {
    const login = { accion: 'LOGIN', entidad: 'usuarios', usuarioId: 'u1', entidadId: 'u1', detalle: 'Inicio de sesión exitoso (admin, canal=web)' };
    const events = auditEvents([
      { ...login, _id: '1', fecha: '2027-01-01T01:00:00Z' }, { ...login, _id: '2', fecha: '2027-01-01T00:30:00Z' }, { ...login, _id: '3', fecha: '2026-12-30T12:00:00Z' },
    ], names);
    expect(events.map(({ day, times, detail, access }) => ({ day, times, detail, access }))).toEqual([
      { day: '2026-12-31', times: 2, detail: 'Desde la web', access: true }, { day: '2026-12-30', times: 1, detail: 'Desde la web', access: true },
    ]);
  });
});
