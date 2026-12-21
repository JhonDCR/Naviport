/**
 * Confirma un cambio de contraseña y, si el servidor cerró las otras sesiones, lo dice:
 * así el usuario entiende por qué otro equipo pidió volver a entrar. Lo usan la app móvil y la web.
 */
export function mensajeCambioPassword(otrasSesionesCerradas?: boolean): string {
  return otrasSesionesCerradas
    ? 'Contraseña actualizada. Cerramos tus otras sesiones abiertas.'
    : 'Contraseña actualizada correctamente.';
}
