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
  filters?: readonly { key: string; label: string; type?: 'date'; match: (row: Row, value: string) => boolean }[];
}

const number = new Intl.NumberFormat('es-EC');
const date = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
const labels: Readonly<Record<string, string>> = {
  activo: 'Activo', inactivo: 'Inactivo', en_ruta: 'En ruta', en_puerto: 'En puerto',
  retraso: 'Con retraso', retrasado: 'Retrasado', mantenimiento: 'En mantenimiento',
  programado: 'Programado', finalizado: 'Finalizado', cliente: 'Cliente', gerente: 'Gerente',
  admin: 'Administrador', operador: 'Operador', viaje_retrasado: 'Viaje retrasado',
  mantenimiento_vencido: 'Mantenimiento vencido',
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
  cells: (row) => [text(row['nombre']), text(row['ciudad']), text(row['pais'])],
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
  cells: (row) => [
    text(row['nombre']), text(row['correo']), label(row['rol']),
    typeof row['activo'] === 'boolean' ? (row['activo'] ? 'Activo' : 'Suspendido') : '—',
  ],
};

const auditDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit' });
function auditDate(row: Row): string {
  const time = Date.parse(String(row['fecha'] ?? row['timestamp']));
  return Number.isFinite(time) ? auditDay.format(time) : '';
}

export const auditSource: OperationSource = {
  name: 'Auditoría',
  endpoint: 'auth/auditoria?limite=200',
  columns: ['Acción', 'Usuario', 'Entidad', 'Referencia', 'Fecha'],
  cells: row => [text(row['accion']), text(row['usuarioId']), text(row['entidad']), text(row['entidadId']),
    arrival(row['fecha'] ?? row['timestamp'])],
  filters: [
    { key: 'usuario', label: 'ID o correo del usuario', match: (row, value) => String(row['usuarioId']).toLowerCase().includes(value) },
    { key: 'accion', label: 'Acción', match: (row, value) => String(row['accion']).toLowerCase().includes(value) },
    { key: 'desde', label: 'Desde', type: 'date', match: (row, value) => auditDate(row) >= value },
    { key: 'hasta', label: 'Hasta', type: 'date', match: (row, value) => !!auditDate(row) && auditDate(row) <= value },
  ],
};

export function operationRows(data: unknown, source: OperationSource) {
  if (!Array.isArray(data)) throw new Error('Invalid list response');
  return data.map((row: unknown, index: number) => {
    if (!isRecord(row)) throw new Error('Invalid list row');
    const id = row['_id'] ?? row['id'] ?? (source === auditSource ? 'evento-' + index : undefined);
    const cells = source.cells(row);
    if (typeof id !== 'string' || !id || cells[0] === '—') throw new Error('Invalid list row');
    return { id, cells, data: row };
  });
}
