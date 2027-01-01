import { isRecord } from '../api/web-api';
import { avisoBuque, avisoCuenta, avisoViaje } from '../seguridad/en-curso';

type Values = Record<string, string>;
type OperationRow = Record<string, unknown>;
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
  editOnly?: boolean;
  optional?: boolean;
  /** Encabezado del grupo al que pertenece el campo en el formulario. */
  group?: string;
  min?: number;
  max?: number;
  /** Ejemplo del formato esperado, solo donde no es evidente (códigos y coordenadas). */
  placeholder?: string;
}

export interface OperationEdit {
  singular: string;
  /** Qué se puede buscar en la lista, para el texto del buscador («Buscar viaje, buque o puerto»). */
  searchHint?: string;
  fields: readonly Field[];
  filter?: { key: string; choices: readonly Choice[]; read?: (row: OperationRow) => string };
  remove?: (row: OperationRow) => boolean;
  accounts?: boolean;
  allowCreate?: boolean;
  editLabel?: string;
  /** Motivo para pensarlo dos veces: con él, Administración confirma su contraseña antes de editar. */
  caution?: (row: OperationRow) => string;
}

const tripStates = [['programado', 'Programado'], ['en_ruta', 'En ruta'], ['finalizado', 'Finalizado'], ['retrasado', 'Con retraso']] as const;
const shipStates = [['activo', 'Activo'], ['mantenimiento', 'Mantenimiento'], ['inactivo', 'Inactivo']] as const;
const shipOperations = [['en_puerto', 'En puerto'], ['en_ruta', 'En ruta'], ['retraso', 'Con retraso'], ['mantenimiento', 'Mantenimiento'], ['inactivo', 'Inactivo']] as const;
const roles = [['cliente', 'Cliente'], ['operador', 'Operador'], ['gerente', 'Gerente'], ['admin', 'Administrador']] as const;

export const tripEdit: OperationEdit = {
  singular: 'viaje', searchHint: 'Buscar viaje, buque o puerto', caution: avisoViaje,
  filter: { key: 'Estado', choices: tripStates, read: row => String(row['estado']) },
  remove: row => {
    const summary = row['resumenCarga'];
    const containers = isRecord(summary) && typeof summary['contenedores'] === 'number' ? summary['contenedores'] : 0;
    return containers === 0;
  },
  fields: [
    { key: 'codigo', label: 'Código', min: 3, createOnly: true, group: 'Ruta', placeholder: 'V-2026-015' },
    { key: 'buqueId', label: 'Buque', lookup: 'buques', group: 'Ruta' },
    { key: 'estado', label: 'Estado', options: tripStates, initial: 'programado', group: 'Ruta' },
    { key: 'origenId', label: 'Puerto de origen', lookup: 'puertos', group: 'Ruta' },
    { key: 'destinoId', label: 'Puerto de destino', lookup: 'puertos', group: 'Ruta' },
    { key: 'fechaSalida', label: 'Salida', type: 'datetime-local', path: ['fechas', 'salida'], group: 'Fechas (hora de Ecuador)' },
    { key: 'fechaLlegadaEstimada', label: 'Llegada estimada', type: 'datetime-local', path: ['fechas', 'llegadaEstimada'], group: 'Fechas (hora de Ecuador)' },
    { key: 'fechaLlegadaReal', label: 'Llegada real', type: 'datetime-local', path: ['fechas', 'llegadaReal'], optional: true, editOnly: true, group: 'Fechas (hora de Ecuador)' },
    { key: 'capitanAsignado', label: 'Capitán asignado', optional: true, group: 'Operación' },
    { key: 'velocidadNudos', label: 'Velocidad (nudos)', type: 'number', min: 0, optional: true, group: 'Operación' },
    { key: 'ingresosEstimadosUSD', label: 'Ingresos estimados (USD)', type: 'number', min: 0, path: ['finanzas', 'ingresosEstimadosUSD'], optional: true, group: 'Operación' },
    { key: 'costoOperativoUSD', label: 'Costo operativo (USD)', type: 'number', min: 0, path: ['finanzas', 'costoOperativoUSD'], optional: true, group: 'Operación' },
    { key: 'longitud', label: 'Longitud', type: 'number', min: -180, max: 180, path: ['ultimaPosicion', 'coordinates', '0'], optional: true, editOnly: true, group: 'Última posición', placeholder: 'Ej. -79.9 (oeste negativo)' },
    { key: 'latitud', label: 'Latitud', type: 'number', min: -90, max: 90, path: ['ultimaPosicion', 'coordinates', '1'], optional: true, editOnly: true, group: 'Última posición', placeholder: 'Ej. -2.2 (sur negativo)' },
  ],
};

export const shipEdit: OperationEdit = {
  singular: 'buque', searchHint: 'Buscar buque, IMO o capitán', caution: avisoBuque,
  filter: { key: 'Estado operativo', choices: shipOperations, read: row => String(row['estadoOperativo'] ?? row['estado']) },
  remove: () => true,
  fields: [
    { key: 'nombre', label: 'Nombre' }, { key: 'imo', label: 'IMO', placeholder: 'IMO-9876543' },
    { key: 'tipo', label: 'Tipo de buque' }, { key: 'bandera', label: 'Bandera' },
    { key: 'capacidadToneladas', label: 'Capacidad (t)', type: 'number', min: 0 },
    { key: 'capitan', label: 'Capitán', optional: true },
    { key: 'estado', label: 'Estado del registro', options: shipStates, initial: 'activo' },
    { key: 'estadoOperativo', label: 'Estado operativo', options: shipOperations, initial: 'en_puerto' },
  ],
};

export const gerenteShipEdit: OperationEdit = {
  singular: 'buque', searchHint: 'Buscar buque, IMO o capitán',
  allowCreate: false,
  editLabel: 'Cambiar estado',
  filter: shipEdit.filter,
  fields: [
    { key: 'estado', label: 'Estado del registro', options: shipStates, initial: 'activo' },
    { key: 'estadoOperativo', label: 'Estado operativo', options: shipOperations, initial: 'en_puerto' },
  ],
};

export const portEdit: OperationEdit = {
  singular: 'puerto', searchHint: 'Buscar puerto, ciudad o país', remove: () => true,
  fields: [
    { key: 'nombre', label: 'Nombre' }, { key: 'ciudad', label: 'Ciudad' }, { key: 'pais', label: 'País' },
    { key: 'longitud', label: 'Longitud', type: 'number', min: -180, max: 180, path: ['ubicacion', 'coordinates', '0'], placeholder: 'Ej. -79.9 (oeste negativo)' },
    { key: 'latitud', label: 'Latitud', type: 'number', min: -90, max: 90, path: ['ubicacion', 'coordinates', '1'], placeholder: 'Ej. -2.2 (sur negativo)' },
  ],
};

export const accountEdit: OperationEdit = {
  singular: 'usuario', searchHint: 'Buscar nombre o correo', accounts: true, caution: avisoCuenta,
  filter: { key: 'Estado', choices: [['true', 'Activo'], ['false', 'Suspendido']], read: row => String(row['activo']) },
  fields: [
    { key: 'nombre', label: 'Nombre', min: 2 },
    { key: 'correo', label: 'Correo', type: 'email', createOnly: true },
    { key: 'password', label: 'Contraseña inicial', type: 'password', min: 6, createOnly: true },
    { key: 'rol', label: 'Rol', options: roles, initial: 'cliente' },
  ],
};

/** Ecuador continental está en UTC−5 todo el año (sin horario de verano). */
const ecuadorOffsetMs = 5 * 3600_000;
/** Instante ISO → valor de `datetime-local` en hora de Ecuador. */
export function toEcuadorInput(time: number): string {
  return new Date(time - ecuadorOffsetMs).toISOString().slice(0, 16);
}
/** Valor de `datetime-local` escrito en hora de Ecuador → instante en milisegundos. */
export function fromEcuadorInput(value: string): number {
  return Date.parse(value + ':00-05:00');
}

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
    return Number.isFinite(time) ? toEcuadorInput(time) : '';
  }
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

/** Qué falta, dicho del campo concreto: «Elige el buque.» en vez de un «Completa este campo.» repetido en todo el formulario. */
const missing: Readonly<Record<string, string>> = {
  codigo: 'Escribe el código del viaje.', buqueId: 'Elige el buque.',
  origenId: 'Elige el puerto de origen.', destinoId: 'Elige el puerto de destino.',
  fechaSalida: 'Indica la fecha de salida.', fechaLlegadaEstimada: 'Indica la llegada estimada.',
  nombre: 'Escribe el nombre.', imo: 'Escribe el número IMO.', tipo: 'Escribe el tipo de buque.', bandera: 'Escribe la bandera.',
  capacidadToneladas: 'Indica la capacidad en toneladas.', ciudad: 'Escribe la ciudad.', pais: 'Escribe el país.',
  longitud: 'Indica la longitud.', latitud: 'Indica la latitud.',
  correo: 'Escribe el correo.', password: 'Escribe una contraseña inicial.',
};

export function requiredMessage(field: Field): string {
  return missing[field.key] ?? (field.lookup || field.options ? `Elige una opción en «${field.label}».` : `Completa «${field.label}».`);
}

export function fieldError(field: Field, value: string): string {
  if (field.type !== 'password') value = value.trim();
  if (!value) return field.optional ? '' : requiredMessage(field);
  if (field.type === 'number') {
    const number = Number(value);
    if (!Number.isFinite(number) || number < (field.min ?? -Infinity) || number > (field.max ?? Infinity)) {
      return field.max === undefined ? `El mínimo es ${field.min}.` : `Usa un valor entre ${field.min} y ${field.max}.`;
    }
  } else if (value.length < (field.min ?? 0)) return `Escribe al menos ${field.min} caracteres.`;
  if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Escribe un correo válido.';
  if (field.type === 'datetime-local' && !Number.isFinite(fromEcuadorInput(value))) return 'Indica una fecha válida.';
  return '';
}

export function relationError(values: Values): string {
  if (values['origenId'] && values['origenId'] === values['destinoId']) return 'Selecciona puertos de origen y destino distintos.';
  if (values['fechaSalida'] && values['fechaLlegadaEstimada'] && values['fechaLlegadaEstimada'] <= values['fechaSalida']) {
    return 'La llegada estimada debe ser posterior a la salida.';
  }
  const lon = (values['longitud'] ?? '').trim();
  const lat = (values['latitud'] ?? '').trim();
  if ((lon && !lat) || (!lon && lat)) {
    return 'Indica tanto la longitud como la latitud, o deja ambos campos vacíos.';
  }
  return '';
}

export function operationPayload(fields: readonly Field[], values: Values, original?: Values): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const field of fields) {
    const value = values[field.key] ?? '';
    const trimmed = field.type === 'password' ? value : value.trim();
    if (original?.[field.key] === value || (field.optional && !trimmed)) continue;
    if (field.type === 'number') result[field.key] = Number(trimmed);
    else if (field.type === 'datetime-local') result[field.key] = new Date(fromEcuadorInput(trimmed)).toISOString();
    else result[field.key] = trimmed;
  }
  const lon = (values['longitud'] ?? '').trim();
  const lat = (values['latitud'] ?? '').trim();
  if ('longitud' in result || 'latitud' in result) {
    if (lon && lat) {
      result['coordenadas'] = [Number(lon), Number(lat)];
    }
    delete result['longitud'];
    delete result['latitud'];
  }
  return result;
}
