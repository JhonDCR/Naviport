import { countryName } from '../ui/format';
import { isRecord } from '../api/web-api';

type Cell = string | number;
type Row = Record<string, unknown>;

export interface OperationSource {
  name: string;
  endpoint: string;
  columns: readonly string[];
  cells: (row: Row) => readonly Cell[];
  /** Índice de la columna que representa un estado y recibe color; sin él ninguna celda se colorea. */
  statusColumn?: number;
  /** `date` muestra un calendario; con `options` se elige de una lista; si no, se escribe. */
  filters?: readonly {
    key: string; label: string; type?: 'date'; options?: readonly (readonly [value: string, label: string])[];
    match: (row: Row, value: string) => boolean;
  }[];
  /** Consulta también las cuentas para mostrar nombres en lugar de identificadores (solo Administración). */
  users?: boolean;
}

const number = new Intl.NumberFormat('es-EC');
const date = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
const labels: Readonly<Record<string, string>> = {
  activo: 'Activo', inactivo: 'Inactivo', en_ruta: 'En ruta', en_puerto: 'En puerto',
  retraso: 'Con retraso', retrasado: 'Con retraso', mantenimiento: 'En mantenimiento',
  programado: 'Programado', finalizado: 'Finalizado', cliente: 'Cliente', gerente: 'Gerente',
  admin: 'Administrador', operador: 'Operador', viaje_retrasado: 'Viaje con retraso',
  mantenimiento_vencido: 'Mantenimiento vencido', viajes: 'Viajes', buques: 'Buques', puertos: 'Puertos',
  cargas: 'Cargas', mantenimientos: 'Mantenimientos', usuarios: 'Usuarios', paneles: 'Tableros',
  cotizaciones: 'Cotizaciones', alertas_web: 'Alertas', alertas_activas: 'Alertas', incidentes: 'Incidentes',
  soporte: 'Soporte', turnos: 'Turnos',
};

function text(value: unknown): string {
  return typeof value === 'string' && value.trim() ? value : '—';
}

function nested(row: Row, key: string, field: string): unknown {
  const value = row[key];
  return isRecord(value) ? value[field] : undefined;
}

function label(value: unknown): string {
  return typeof value === 'string' && Object.hasOwn(labels, value)
    ? labels[value] : text(value).replaceAll('_', ' ');
}

function arrival(value: unknown): string {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? date.format(time) : '—';
}

export const fleetSource: OperationSource = {
  name: 'Buques',
  endpoint: 'buques',
  columns: ['Buque', 'IMO', 'Tipo', 'Capacidad', 'Estado operativo', 'Capitán'],
  statusColumn: 4,
  cells: (row) => [
    text(row['nombre']), text(row['imo']), label(row['tipo']),
    typeof row['capacidadToneladas'] === 'number' ? `${number.format(row['capacidadToneladas'])} t` : '—',
    label(row['estadoOperativo'] ?? row['estado']), text(row['capitan']),
  ],
};

export const portSource: OperationSource = {
  name: 'Puertos',
  endpoint: 'puertos',
  columns: ['Puerto', 'Ciudad', 'País'],
  cells: (row) => [text(row['nombre']), text(row['ciudad']), countryName(text(row['pais']))],
};

export const tripSource: OperationSource = {
  name: 'Viajes',
  endpoint: 'viajes',
  columns: ['Viaje', 'Buque', 'Origen', 'Destino', 'Estado', 'Llegada estimada'],
  statusColumn: 4,
  cells: (row) => [
    text(row['codigo']), text(nested(row, 'buqueId', 'nombre')), text(nested(row, 'origenId', 'ciudad')),
    text(nested(row, 'destinoId', 'ciudad')), label(row['estado']), arrival(nested(row, 'fechas', 'llegadaEstimada')),
  ],
};

export const accountSource: OperationSource = {
  name: 'Usuarios',
  endpoint: 'auth/usuarios',
  columns: ['Nombre', 'Correo', 'Rol', 'Estado'],
  statusColumn: 3,
  filters: [{
    key: 'rol', label: 'Rol',
    options: [['cliente', 'Cliente'], ['operador', 'Operador'], ['gerente', 'Gerente'], ['admin', 'Administrador']],
    match: (row, value) => row['rol'] === value,
  }],
  cells: (row) => [
    text(row['nombre']), text(row['correo']), label(row['rol']),
    typeof row['activo'] === 'boolean' ? (row['activo'] ? 'Activo' : 'Suspendido') : '—',
  ],
};

const auditMoment = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' });
const auditActions: Readonly<Record<string, string>> = {
  LOGIN: 'Inició sesión', LOGOUT: 'Cerró sesión', LOGIN_BLOQUEADO: 'Acceso bloqueado por intentos fallidos',
  CAMBIAR_PASSWORD: 'Cambió su contraseña', PUBLICAR_PANEL: 'Publicó un tablero', GUARDAR_BORRADORES: 'Guardó tableros',
  DECIDIR_COTIZACION: 'Respondió una cotización', ACTUALIZAR_ALERTA_WEB: 'Actualizó una alerta',
  RESOLVER_ALERTA_ACTIVA: 'Cerró una alerta', INICIAR_TURNO: 'Inició un turno', FINALIZAR_TURNO: 'Finalizó un turno',
  REPORTAR_INCIDENTE: 'Reportó un incidente', ACTUALIZAR_ESTADO_INCIDENTE: 'Cambió el estado de un incidente',
  CREAR_TICKET_SOPORTE: 'Abrió una solicitud de soporte', RESPONDER_TICKET_SOPORTE: 'Respondió una solicitud de soporte',
  CONSULTAR_KPIS: 'Consultó indicadores', SEED_INICIAL: 'Carga inicial de datos',
};
const auditVerbs: Readonly<Record<string, string>> = { CREAR: 'Creó', ACTUALIZAR: 'Actualizó', ELIMINAR: 'Eliminó' };
const auditEntities: Readonly<Record<string, string>> = {
  VIAJES: 'un viaje', BUQUES: 'un buque', PUERTOS: 'un puerto', MANTENIMIENTOS: 'un mantenimiento', CARGAS: 'una carga',
  USUARIO: 'un usuario', INCIDENTE: 'un incidente', PANELES: 'tableros',
};

/** Acción de auditoría en lenguaje natural: `CREAR_VIAJES` → «Creó un viaje». */
export function auditAction(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  if (Object.hasOwn(auditActions, value)) return auditActions[value];
  const [verb, ...rest] = value.split('_');
  const entity = rest.join('_');
  if (Object.hasOwn(auditVerbs, verb) && Object.hasOwn(auditEntities, entity)) return `${auditVerbs[verb]} ${auditEntities[entity]}`;
  const text = value.replaceAll('_', ' ').toLocaleLowerCase('es');
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

const auditDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
function auditDate(row: Row): string {
  const time = Date.parse(String(row['fecha'] ?? row['timestamp']));
  return Number.isFinite(time) ? auditDay.format(time) : '';
}

function auditTime(row: Row): string {
  const time = Date.parse(String(row['fecha'] ?? row['timestamp']));
  return Number.isFinite(time) ? auditMoment.format(time) : '—';
}

export const auditSource: OperationSource = {
  name: 'Auditoría',
  endpoint: 'auth/auditoria?limite=200',
  users: true,
  columns: ['Acción', 'Usuario', 'Sección', 'Referencia', 'Fecha y hora'],
  cells: row => [auditAction(row['accion']), text(row['usuarioNombre'] ?? row['usuarioId']), label(row['entidad']),
    text(row['entidadNombre'] ?? row['entidadId']), auditTime(row)],
  filters: [
    { key: 'usuarioId', label: 'Usuario', match: (row, value) => [row['usuarioNombre'], row['usuarioId']]
      .some(item => String(item ?? '').toLowerCase().includes(value)) },
    { key: 'accion', label: 'Acción', match: (row, value) => [auditAction(row['accion']), row['accion']]
      .some(item => String(item ?? '').toLowerCase().includes(value)) },
    { key: 'desde', label: 'Desde', type: 'date', match: (row, value) => auditDate(row) >= value },
    { key: 'hasta', label: 'Hasta', type: 'date', match: (row, value) => !!auditDate(row) && auditDate(row) <= value },
  ],
};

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

export function operationRows(data: unknown, source: OperationSource, users?: ReadonlyMap<string, string>) {
  if (!Array.isArray(data)) throw new Error('Invalid list response');
  return data.map((value: unknown, index: number) => {
    if (!isRecord(value)) throw new Error('Invalid list row');
    const name = users?.get(String(value['usuarioId']));
    const reference = value['entidad'] === 'usuarios' ? users?.get(String(value['entidadId'])) : undefined;
    const row = name || reference ? { ...value, usuarioNombre: name, entidadNombre: reference } : value;
    const id = row['_id'] ?? row['id'] ?? (source === auditSource ? 'evento-' + index : undefined);
    const cells = source.cells(row);
    if (typeof id !== 'string' || !id.trim()) throw new Error('Invalid list row');
    return { id, cells, data: row };
  });
}
