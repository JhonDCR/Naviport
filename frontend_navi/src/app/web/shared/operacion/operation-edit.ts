import { isRecord } from '../api/web-api';

type Values = Record<string, string>;
export type OperationRow = Record<string, unknown>;
type Choice = readonly [value: string, label: string];
export interface Field {
  key: string;
  label: string;
  type?: 'email' | 'password' | 'number' | 'datetime-local';
  options?: readonly Choice[];
  lookup?: 'buques' | 'puertos';
  path?: readonly string[];
  initial?: string;
  createOnly?: boolean;
  optional?: boolean;
  min?: number;
  max?: number;
}

export interface OperationEdit {
  singular: string;
  fields: readonly Field[];
  filter?: { key: string; choices: readonly Choice[]; read?: (row: OperationRow) => string };
  remove?: (row: OperationRow) => boolean;
  accounts?: boolean;
}

const tripStates = [['programado', 'Programado'], ['en_ruta', 'En ruta'], ['finalizado', 'Finalizado'], ['retrasado', 'Retrasado']] as const;
const shipStates = [['activo', 'Activo'], ['mantenimiento', 'Mantenimiento'], ['inactivo', 'Inactivo']] as const;
const shipOperations = [['en_puerto', 'En puerto'], ['en_ruta', 'En ruta'], ['retraso', 'Con retraso'], ['mantenimiento', 'Mantenimiento'], ['inactivo', 'Inactivo']] as const;
const roles = [['cliente', 'Cliente'], ['operador', 'Operador'], ['gerente', 'Gerente'], ['admin', 'Administrador']] as const;

export const tripEdit: OperationEdit = {
  singular: 'viaje',
  filter: { key: 'Estado', choices: tripStates, read: row => String(row['estado']) },
  remove: row => row['estado'] === 'programado',
  fields: [
    { key: 'codigo', label: 'Código', min: 3, createOnly: true },
    { key: 'buqueId', label: 'Buque', lookup: 'buques' },
    { key: 'origenId', label: 'Puerto de origen', lookup: 'puertos' },
    { key: 'destinoId', label: 'Puerto de destino', lookup: 'puertos' },
    { key: 'fechaSalida', label: 'Salida (UTC)', type: 'datetime-local', path: ['fechas', 'salida'] },
    { key: 'fechaLlegadaEstimada', label: 'Llegada estimada (UTC)', type: 'datetime-local', path: ['fechas', 'llegadaEstimada'] },
    { key: 'estado', label: 'Estado', options: tripStates, initial: 'programado' },
  ],
};

export const shipEdit: OperationEdit = {
  singular: 'buque',
  filter: { key: 'Estado operativo', choices: shipOperations, read: row => String(row['estadoOperativo'] ?? row['estado']) },
  remove: () => true,
  fields: [
    { key: 'nombre', label: 'Nombre' }, { key: 'imo', label: 'IMO' },
    { key: 'tipo', label: 'Tipo de buque' }, { key: 'bandera', label: 'Bandera' },
    { key: 'capacidadToneladas', label: 'Capacidad (t)', type: 'number', min: 0 },
    { key: 'capitan', label: 'Capitán', optional: true },
    { key: 'estado', label: 'Estado del registro', options: shipStates, initial: 'activo' },
    { key: 'estadoOperativo', label: 'Estado operativo', options: shipOperations, initial: 'en_puerto' },
  ],
};

export const portEdit: OperationEdit = {
  singular: 'puerto', remove: () => true,
  fields: [
    { key: 'nombre', label: 'Nombre' }, { key: 'ciudad', label: 'Ciudad' }, { key: 'pais', label: 'País' },
    { key: 'longitud', label: 'Longitud', type: 'number', min: -180, max: 180, path: ['ubicacion', 'coordinates', '0'] },
    { key: 'latitud', label: 'Latitud', type: 'number', min: -90, max: 90, path: ['ubicacion', 'coordinates', '1'] },
  ],
};

export const accountEdit: OperationEdit = {
  singular: 'usuario', accounts: true,
  filter: { key: 'Estado', choices: [['true', 'Activo'], ['false', 'Suspendido']], read: row => String(row['activo']) },
  fields: [
    { key: 'nombre', label: 'Nombre', min: 2 },
    { key: 'correo', label: 'Correo', type: 'email', createOnly: true },
    { key: 'password', label: 'Contraseña inicial', type: 'password', min: 8, createOnly: true },
    { key: 'rol', label: 'Rol', options: roles, initial: 'cliente' },
  ],
};

function pathValue(row: OperationRow, path: readonly string[]): unknown {
  return path.reduce<unknown>((value, key) => {
    if (Array.isArray(value)) return value[Number(key)];
    return isRecord(value) ? value[key] : undefined;
  }, row);
}

export function fieldValue(field: Field, row?: OperationRow): string {
  if (!row) return field.initial ?? '';
  const value = pathValue(row, field.path ?? [field.key]);
  if (field.lookup && isRecord(value)) return String(value['_id'] ?? value['id'] ?? '');
  if (field.type === 'datetime-local') {
    const time = typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 16) : '';
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

export function fieldError(field: Field, value: string): string {
  if (field.type !== 'password') value = value.trim();
  if (!value) return field.optional ? '' : 'Completa este campo.';
  if (field.type === 'number') {
    const number = Number(value);
    if (!Number.isFinite(number) || number < (field.min ?? -Infinity) || number > (field.max ?? Infinity)) {
      return field.max === undefined ? `El mínimo es ${field.min}.` : `Usa un valor entre ${field.min} y ${field.max}.`;
    }
  } else if (value.length < (field.min ?? 0)) return `Escribe al menos ${field.min} caracteres.`;
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Escribe un correo válido.';
  if (field.type === 'datetime-local' && !Number.isFinite(Date.parse(value + 'Z'))) return 'Indica una fecha válida.';
  return '';
}

export function relationError(values: Values): string {
  if (values['origenId'] && values['origenId'] === values['destinoId']) return 'Selecciona puertos de origen y destino distintos.';
  if (values['fechaSalida'] && values['fechaLlegadaEstimada'] && values['fechaLlegadaEstimada'] < values['fechaSalida']) {
    return 'La llegada estimada debe ser igual o posterior a la salida.';
  }
  return '';
}

export function operationPayload(fields: readonly Field[], values: Values, original?: Values): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key];
    if (original?.[field.key] === value || (!original && field.optional && !value)) continue;
    if (field.type === 'number') result[field.key] = Number(value);
    else if (field.type === 'datetime-local') result[field.key] = new Date(value + 'Z').toISOString();
    else result[field.key] = field.type === 'password' ? value : value.trim();
  }
  if ('longitud' in result || 'latitud' in result) {
    result['coordenadas'] = [Number(values['longitud']), Number(values['latitud'])];
    delete result['longitud'];
    delete result['latitud'];
  }
  return result;
}
