import { isRecord } from '../api/web-api';

export type TipoCarga = 'Seco' | 'Refrigerado';
export type EstadoAduana = 'pendiente' | 'declarado' | 'liberado';

type Reference = Record<string, unknown> | string;

export interface EventoCarga {
  estado: string;
  fecha: string;
  ubicacion: string;
  descripcion?: string;
  completado?: boolean;
}

export interface Carga {
  _id: string;
  codigoContenedor: string;
  tipo: TipoCarga;
  pesoToneladas: number;
  numeroPrecinto?: string;
  valorFleteUSD?: number;
  cotizacionId?: string;
  viajeId?: Reference;
  clienteId?: Reference;
  manifiestoAduanero?: { partidaArancelaria?: string; estadoAduana?: EstadoAduana };
  historialEventos?: EventoCarga[];
}

export interface Opcion {
  id: string;
  label: string;
}

export const aduana: Record<EstadoAduana, { label: string; tone: string }> = {
  pendiente: { label: 'Pendiente', tone: 'pending' },
  declarado: { label: 'Declarada', tone: 'info' },
  liberado: { label: 'Liberada', tone: 'success' },
};

export const estadoAduana = (carga: Carga) => aduana[carga.manifiestoAduanero?.estadoAduana ?? 'declarado'];

const text = (value: unknown): string => typeof value === 'string' ? value : '';

export function referenceId(ref: unknown): string {
  return isRecord(ref) ? text(ref['_id']) || text(ref['id']) : text(ref);
}

const field = (ref: unknown, key: string): string => isRecord(ref) ? text(ref[key]) : '';

export function clienteNombre(carga: Carga): string {
  return field(carga.clienteId, 'nombre') || field(carga.clienteId, 'correo') || referenceId(carga.clienteId) || 'Sin cliente';
}

export interface ViajeTexto {
  codigo: string;
  buque: string;
  origen: string;
  destino: string;
  ruta: string;
}

/** Código, buque y ruta de un viaje, venga completo o solo como referencia. */
export function viajeTexto(viaje: unknown): ViajeTexto {
  const [origen, destino] = [field(isRecord(viaje) && viaje['origenId'], 'ciudad'), field(isRecord(viaje) && viaje['destinoId'], 'ciudad')];
  return {
    codigo: field(viaje, 'codigo') || referenceId(viaje) || 'Sin viaje',
    buque: field(isRecord(viaje) && viaje['buqueId'], 'nombre'),
    origen,
    destino,
    ruta: origen && destino ? `${origen} → ${destino}` : '',
  };
}

export function opcionViaje(viaje: Record<string, unknown>): Opcion {
  const { codigo, buque, ruta } = viajeTexto(viaje);
  return { id: referenceId(viaje), label: [codigo, buque, ruta].filter(Boolean).join(' · ') };
}

export function opcionCliente(cliente: unknown): Opcion {
  const id = referenceId(cliente);
  const [nombre, correo] = [field(cliente, 'nombre'), field(cliente, 'correo')];
  return { id, label: nombre && correo ? `${nombre} (${correo})` : nombre || correo || id };
}

/** Clientes que aparecen en las cargas: Gerencia no puede consultar la lista de usuarios. */
export function clientesDe(cargas: readonly Carga[]): Opcion[] {
  const clientes = new Map(cargas.filter(carga => isRecord(carga.clienteId)).map(carga => {
    const opcion = opcionCliente(carga.clienteId);
    return [opcion.id, opcion];
  }));
  return [...clientes.values()].sort((a, b) => a.label.localeCompare(b.label, 'es'));
}

/** Ciudades de salida o llegada de las cargas, sin repetir y en orden alfabético. */
export function ciudadesDe(cargas: readonly Carga[], extremo: 'origen' | 'destino'): string[] {
  return [...new Set(cargas.map(carga => viajeTexto(carga.viajeId)[extremo]))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'));
}

export function filtrarCargas(cargas: readonly Carga[], busqueda: string, origen = '', destino = ''): Carga[] {
  const query = busqueda.trim().toLocaleLowerCase('es-EC');
  return cargas.filter(carga => {
    const trip = viajeTexto(carga.viajeId);
    if ((origen && trip.origen !== origen) || (destino && trip.destino !== destino)) return false;
    return !query || [carga.codigoContenedor, carga.numeroPrecinto, clienteNombre(carga), trip.codigo, trip.buque, trip.ruta]
      .some(value => value?.toLocaleLowerCase('es-EC').includes(query));
  });
}
