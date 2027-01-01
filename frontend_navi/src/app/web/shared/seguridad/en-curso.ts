import { isRecord } from '../api/web-api';

const campo = (fila: unknown, clave: string): string => isRecord(fila) && typeof fila[clave] === 'string' ? fila[clave] : '';

/** Por qué conviene pensarlo antes de cambiar un registro que ya está en marcha; vacío si todavía se puede tocar sin consecuencias. */
export function avisoViaje(viaje: unknown): string {
  switch (campo(viaje, 'estado')) {
    case 'en_ruta': return 'Este viaje ya está en ruta. Lo que cambies lo verán los clientes en su seguimiento.';
    case 'retrasado': return 'Este viaje ya salió y va con retraso. Lo que cambies lo verán los clientes en su seguimiento.';
    case 'finalizado': return 'Este viaje ya terminó. Si lo cambias, también cambian los reportes de ese mes.';
    default: return '';
  }
}

export function avisoBuque(buque: unknown): string {
  return ['en_ruta', 'retraso'].includes(campo(buque, 'estadoOperativo')) ? 'Este buque está navegando. Lo que cambies afecta a su viaje en curso.' : '';
}

export function avisoCarga(carga: unknown): string {
  const estado = isRecord(carga) ? campo(carga['viajeId'], 'estado') : '';
  if (estado === 'finalizado') return 'Esta carga ya se entregó. Si la cambias, también cambian sus documentos y los reportes.';
  return estado === 'en_ruta' || estado === 'retrasado' ? 'Esta carga ya va en camino. Lo que cambies lo verá el cliente en su seguimiento.' : '';
}

export const avisoMantenimiento = (trabajo: unknown): string =>
  campo(trabajo, 'estado') === 'completado' ? 'Este trabajo ya está completado.' : '';

export const avisoCuenta = (): string => 'Las cuentas deciden quién entra a NaviPort y qué puede hacer.';
