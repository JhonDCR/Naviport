import { isRecord } from '../../shared/api/web-api';
import { sentence } from '../../shared/ui/format';

type Row = Record<string, unknown>;
const actions: Readonly<Record<string, string>> = {
  LOGIN: 'Inició sesión', LOGOUT: 'Cerró sesión', LOGIN_BLOQUEADO: 'Acceso bloqueado por intentos fallidos',
  CAMBIAR_PASSWORD: 'Cambió su contraseña', PUBLICAR_PANEL: 'Publicó un tablero', GUARDAR_BORRADORES: 'Guardó tableros',
  DECIDIR_COTIZACION: 'Respondió una cotización', ACTUALIZAR_ALERTA_WEB: 'Actualizó una alerta',
  RESOLVER_ALERTA_ACTIVA: 'Cerró una alerta', INICIAR_TURNO: 'Inició un turno', FINALIZAR_TURNO: 'Finalizó un turno',
  REPORTAR_INCIDENTE: 'Reportó un incidente', ACTUALIZAR_ESTADO_INCIDENTE: 'Cambió el estado de un incidente',
  CREAR_TICKET_SOPORTE: 'Abrió una solicitud de soporte', RESPONDER_TICKET_SOPORTE: 'Respondió una solicitud de soporte',
  CAMBIAR_ESTADO_TICKET_SOPORTE: 'Cambió el estado de una solicitud de soporte',
  ACTIVAR_CONFIRMACION: 'Activó pedir la contraseña antes de editar', DESACTIVAR_CONFIRMACION: 'Desactivó pedir la contraseña antes de editar',
  CONSULTAR_KPIS: 'Consultó indicadores', SEED_INICIAL: 'Cargó los datos iniciales',
};
const verbs: Readonly<Record<string, string>> = { CREAR: 'Creó', ACTUALIZAR: 'Actualizó', ELIMINAR: 'Eliminó', SUSPENDER: 'Suspendió', ACTIVAR: 'Activó' };
const entities: Readonly<Record<string, string>> = {
  VIAJES: 'un viaje', BUQUES: 'un buque', PUERTOS: 'un puerto', MANTENIMIENTOS: 'un mantenimiento', CARGAS: 'una carga',
  USUARIO: 'un usuario', INCIDENTE: 'un incidente', PANELES: 'tableros',
};
/** Sección donde ocurrió, con su página. */
const sections: Readonly<Record<string, { label: string; path?: string }>> = {
  viajes: { label: 'Viajes', path: '/admin/viajes' }, buques: { label: 'Buques', path: '/admin/buques' }, puertos: { label: 'Puertos', path: '/admin/puertos' },
  cargas: { label: 'Cargas', path: '/admin/cargas' }, mantenimientos: { label: 'Mantenimientos', path: '/admin/mantenimientos' },
  incidentes: { label: 'Incidentes', path: '/admin/incidentes' }, turnos: { label: 'Turnos', path: '/admin/incidentes' },
  usuarios: { label: 'Usuarios', path: '/admin/usuarios' }, paneles: { label: 'Tableros', path: '/admin/tableros' },
  cotizaciones: { label: 'Cotizaciones', path: '/admin/cotizaciones' }, tickets_soporte: { label: 'Soporte', path: '/admin/soporte' },
  geo_puntos: { label: 'Mapa', path: '/admin/mapa' }, alertas_web: { label: 'Alertas' }, alertas_activas: { label: 'Alertas' },
  kpis: { label: 'Indicadores' }, sistema: { label: 'Sistema' },
};
const accessActions: ReadonlySet<string> = new Set(['LOGIN', 'LOGOUT', 'LOGIN_BLOQUEADO']);
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Acción de auditoría en lenguaje natural: `CREAR_VIAJES` → «Creó un viaje». */
export function auditAction(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Acción sin nombre';
  if (Object.hasOwn(actions, value)) return actions[value];
  const [verb, ...rest] = value.split('_');
  const entity = rest.join('_');
  if (Object.hasOwn(verbs, verb) && Object.hasOwn(entities, entity)) return `${verbs[verb]} ${entities[entity]}`;
  return sentence(value.toLocaleLowerCase('es'));
}

/** Nombre visible de cada cuenta, por ID y por correo (la auditoría usa uno u otro). */
export function userNames(data: unknown): Map<string, string> {
  const names = new Map<string, string>();
  if (!Array.isArray(data)) return names;
  for (const user of data) {
    if (!isRecord(user) || typeof user['nombre'] !== 'string') continue;
    for (const key of [user['_id'], user['id'], user['correo']]) if (typeof key === 'string') names.set(key, user['nombre']);
  }
  return names;
}

export interface AuditEvent {
  key: string;
  action: string;
  who: string;
  detail: string;
  section: string;
  path?: string;
  /** Entrada o salida de una cuenta, no un cambio en los datos. */
  access: boolean;
  danger: boolean;
  time: number;
  /** «2026-12-31» en hora de Ecuador. */
  day: string;
  /** Veces seguidas que se repitió. */
  times: number;
}

function detailOf(row: Row): string {
  const detail = typeof row['detalle'] === 'string' ? row['detalle'].trim() : '';
  if (row['accion'] === 'LOGIN') return /canal=web/.test(detail) ? 'Desde la web' : /canal=/.test(detail) ? 'Desde la app móvil' : '';
  return detail.replace(/\((agente_aduanas|supervisor|fallo_app|consulta_general)\) /u, '').replace('en_proceso', 'en proceso');
}

/** Eventos del más reciente al más antiguo. Los idénticos y seguidos del mismo día se juntan en uno. */
export function auditEvents(rows: readonly Row[], names: ReadonlyMap<string, string>): AuditEvent[] {
  const events = rows.map((row, index): AuditEvent => {
    const time = Date.parse(String(row['fecha'] ?? row['timestamp'] ?? ''));
    const user = String(row['usuarioId'] ?? '');
    const action = String(row['accion'] ?? '');
    const section = sections[String(row['entidad'])];
    const target = row['entidad'] === 'usuarios' && row['entidadId'] !== user ? names.get(String(row['entidadId'])) : undefined;
    return {
      key: String(row['_id'] ?? index), action: auditAction(action), who: names.get(user) ?? (user.includes('@') ? user : user ? 'Cuenta eliminada' : 'Sistema'),
      detail: target ?? detailOf(row), section: section?.label ?? sentence(String(row['entidad'] ?? 'Otra')), path: section?.path,
      access: accessActions.has(action), danger: action === 'LOGIN_BLOQUEADO' || action.startsWith('ELIMINAR') || action === 'DESACTIVAR_CONFIRMACION',
      time: Number.isFinite(time) ? time : 0, day: Number.isFinite(time) ? dayFormat.format(time) : '', times: 1,
    };
  }).sort((a, b) => b.time - a.time);
  return events.reduce<AuditEvent[]>((list, event) => {
    const last = list.at(-1);
    if (last && last.day === event.day && last.who === event.who && last.action === event.action && last.detail === event.detail) last.times += 1;
    else list.push(event);
    return list;
  }, []);
}
