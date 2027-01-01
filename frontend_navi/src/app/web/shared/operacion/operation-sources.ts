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
  filters?: readonly {
    key: string; label: string; options: readonly (readonly [value: string, label: string])[];
    match: (row: Row, value: string) => boolean;
  }[];
  /** Orden de las filas; sin él se respeta el del servidor. */
  order?: (a: Row, b: Row) => number;
}

const number = new Intl.NumberFormat('es-EC');
const date = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' });
const labels: Readonly<Record<string, string>> = {
  activo: 'Activo', inactivo: 'Inactivo', en_ruta: 'En ruta', en_puerto: 'En puerto',
  retraso: 'Con retraso', retrasado: 'Con retraso', mantenimiento: 'En mantenimiento',
  programado: 'Programado', finalizado: 'Finalizado', cliente: 'Cliente', gerente: 'Gerente',
  admin: 'Administrador', operador: 'Operador',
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

/** Lo que está en curso primero, por llegada; después lo terminado, de lo más reciente a lo más antiguo. */
const tripOrder = ['retrasado', 'en_ruta', 'programado'];
function compareTrips(a: Row, b: Row): number {
  const rank = (row: Row) => (tripOrder.indexOf(String(row['estado'])) + 4) % 4;
  const eta = (row: Row) => Date.parse(String(nested(row, 'fechas', 'llegadaEstimada'))) || 0;
  return rank(a) - rank(b) || (rank(a) === 3 ? eta(b) - eta(a) : eta(a) - eta(b));
}

export const tripSource: OperationSource = {
  name: 'Viajes',
  endpoint: 'viajes',
  order: compareTrips,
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

export function operationRows(data: unknown, source: OperationSource) {
  if (!Array.isArray(data)) throw new Error('Invalid list response');
  const rows = data.map((row: unknown) => {
    if (!isRecord(row)) throw new Error('Invalid list row');
    const id = row['_id'] ?? row['id'];
    if (typeof id !== 'string' || !id.trim()) throw new Error('Invalid list row');
    return { id, cells: source.cells(row), data: row };
  });
  const { order } = source;
  return order ? rows.sort((a, b) => order(a.data, b.data)) : rows;
}
