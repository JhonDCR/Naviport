/**
 * Sesión de la app móvil: vencimiento del token y confirmación reciente con la API. Módulo sin dependencias,
 * para que lo usen el guard, `NaviportApiService` y `plataforma.ts` sin importarse entre sí.
 */

/** Roles de la API. */
export type UserRole = 'cliente' | 'operador' | 'gerente' | 'admin';

/**
 * Roles con app móvil: única definición para el acceso, el guard y el inicio. Gerencia y Administración
 * trabajan solo en el panel web; una sesión móvil de esos roles se descarta (ver `getMobileSession`).
 */
export const ROLES_MOVILES = ['cliente', 'operador'] as const;
export type RolMovil = (typeof ROLES_MOVILES)[number];

export function esRolMovil(rol: unknown): rol is RolMovil {
  return typeof rol === 'string' && (ROLES_MOVILES as readonly string[]).includes(rol);
}

/** Forzado de vista de la pestaña (`?vista=movil|web`); `?vista=auto` o cerrar sesión lo borran. */
export const FORCED_VIEW_KEY = 'naviport_vista';

/** Una confirmación con `GET /auth/perfil` vale este tiempo, como en la web. */
export const SESSION_CHECK_TTL_MS = 60_000;

/**
 * `true` si el token no es un JWT legible o su `exp` ya pasó. Se lee sin red ni verificar la firma:
 * solo evita entrar con un token caducado; la validez real la decide la API en cada petición.
 */
export function jwtExpired(token: string, now = Date.now()): boolean {
  try {
    const payload = token.split('.')[1];
    if (!payload) return true;
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '='));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp !== 'number' || exp * 1000 <= now;
  } catch {
    return true;
  }
}

/** La sesión, solo si su token sigue vigente. */
export function vigente<T extends { token: string }>(session: T | null): T | null {
  return session && !jwtExpired(session.token) ? session : null;
}

let confirmed: { token: string; at: number } | null = null;

/**
 * Marca, en este equipo, que la API ya aceptó este token alguna vez. Solo guarda el final de la firma, que no
 * sirve como credencial. Sin red, el guard solo confía en una sesión con esta marca.
 */
const VERIFIED_KEY = 'naviport_sesion_verificada';
const huella = (token: string) => token.slice(-24);

export function sesionConfirmada(token: string, now = Date.now()): boolean {
  return confirmed?.token === token && now - confirmed.at < SESSION_CHECK_TTL_MS;
}

export function recordarSesionConfirmada(token: string, now = Date.now()): void {
  confirmed = { token, at: now };
  try {
    localStorage.setItem(VERIFIED_KEY, huella(token));
  } catch {
    // Storage may be unavailable.
  }
}

/** `true` si la API ya aceptó este token en este equipo (aunque haya sido en otra apertura de la app). */
export function sesionVerificadaEnEsteEquipo(token: string): boolean {
  try {
    return localStorage.getItem(VERIFIED_KEY) === huella(token);
  } catch {
    return false;
  }
}

/** La sesión, solo si su token sigue vigente y la API ya lo aceptó en este equipo. */
export function verificada<T extends { token: string }>(session: T | null): T | null {
  const current = vigente(session);
  return current && sesionVerificadaEnEsteEquipo(current.token) ? current : null;
}

/** Se llama al cerrar sesión y ante cualquier 401 (`clearSession`). */
export function olvidarSesionConfirmada(): void {
  confirmed = null;
  try {
    localStorage.removeItem(VERIFIED_KEY);
  } catch {
    // Storage may be unavailable.
  }
}
