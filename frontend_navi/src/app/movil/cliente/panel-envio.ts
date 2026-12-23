import { sinDemo } from '../demo.pipe';
import { dia, diasHasta, enDias, fechaBreve, miles } from '../llegada';
import { MobileShipment } from '../mobile.models';
import { puerto } from '../puertos';

/** Cálculos de presentación de los paneles de Cliente: no piden ni cambian datos. */

/** Ruta con códigos si los dos puertos lo tienen, y siempre con los nombres completos. */
export function rutaDeEnvio(envio: MobileShipment): { codigos: [string, string] | null; nombres: string } {
  const origen = puerto(envio.originCity, envio.originCode);
  const destino = puerto(envio.destinationCity, envio.destinationCode);
  const sinRuta = envio.originCity === 'Por confirmar' && envio.destinationCity === 'Por confirmar';
  return {
    codigos: origen.codigo && destino.codigo ? [origen.codigo, destino.codigo] : null,
    nombres: sinRuta ? 'Ruta por confirmar' : `${origen.nombre} – ${destino.nombre}`,
  };
}

/** Titular del envío principal y la frase que lo explica. */
export function titularEnvio(envio: MobileShipment, ahora = new Date()): { titular: string; detalle: string } {
  const fecha = fechaBreve(envio.arrivalDate, ahora);
  const faltan = diasHasta(envio, ahora);
  if (envio.status === 'ENTREGADO') return { titular: 'Entregado', detalle: faltan === null ? '' : `Llegó el ${fecha}` };
  if (faltan === null) return { titular: 'Llegada por confirmar', detalle: '' };
  if (faltan < 0) return { titular: `${enDias(-faltan)} de retraso`, detalle: `Se esperaba el ${fecha}` };
  return { titular: `Llega el ${fecha}`, detalle: faltan === 0 ? 'Es hoy' : `${faltan === 1 ? 'Falta' : 'Faltan'} ${enDias(faltan)}` };
}

/** Lo que va a la derecha de una fila: días tarde o fecha de llegada. */
export function llegadaEnFila(envio: MobileShipment, ahora = new Date()): { cifra: string; nota: string; tarde: boolean } {
  const faltan = diasHasta(envio, ahora);
  if (faltan === null) return { cifra: '', nota: 'Llegada por confirmar', tarde: false };
  if (faltan < 0 && envio.status !== 'ENTREGADO') return { cifra: String(-faltan), nota: faltan === -1 ? 'día tarde' : 'días tarde', tarde: true };
  const [d, mes, anio] = fechaBreve(envio.arrivalDate, ahora).split(' ');
  return { cifra: `${d} ${mes}`, nota: anio ?? (envio.status === 'ENTREGADO' ? 'llegó' : 'llega'), tarde: false };
}

/** Datos del envío principal; el que falta no aparece. */
export function datosDeEnvio(envio: MobileShipment): Array<{ nombre: string; valor: string }> {
  const buque = sinDemo(envio.vessel);
  const carga = [envio.cargoType, envio.weightTons > 0 ? `${miles(envio.weightTons)} t` : ''].filter(Boolean).join(', ');
  return [
    { nombre: 'Buque', valor: buque === 'N/A' || buque.startsWith('Buque pendiente') ? '' : buque },
    { nombre: 'Carga', valor: carga },
    { nombre: 'Avance', valor: `${Math.round(envio.progress * 100)} %` },
  ].filter(({ valor }) => valor);
}

/** Grupos de Envíos, de lo más urgente a lo que aún no zarpa, y dentro de cada uno primero lo más atrasado. */
const GRUPOS: Array<[MobileShipment['status'], string, string]> = [
  ['RETRASADO', 'Con retraso', 'es-retraso'],
  ['EN RUTA', 'En ruta', 'es-mar'],
  ['EN ADUANA', 'En aduana', 'es-aduana'],
  ['PROGRAMADO', 'Programados', 'es-previsto'],
];

export interface GrupoPorEstado {
  estado: MobileShipment['status'];
  titulo: string;
  clase: string;
  envios: MobileShipment[];
}

export function gruposPorEstado(envios: readonly MobileShipment[]): GrupoPorEstado[] {
  return GRUPOS.map(([estado, titulo, clase]) => ({
    estado, titulo, clase,
    envios: envios.filter(({ status }) => status === estado)
      .sort((a, b) => (dia(a.arrivalDate) ?? Infinity) - (dia(b.arrivalDate) ?? Infinity) || 0),
  })).filter((grupo) => grupo.envios.length > 0);
}

const EN_CURSO: Array<[MobileShipment['status'], string, (n: number) => string]> = [
  ['EN RUTA', 'es-mar', () => 'en ruta'],
  ['PROGRAMADO', 'es-previsto', (n) => (n === 1 ? 'programado' : 'programados')],
  ['EN ADUANA', 'es-aduana', () => 'en aduana'],
  ['RETRASADO', 'es-retraso', () => 'con retraso'],
];

/** Envíos en curso por estado: «3 en ruta», «2 programados»… */
export function flotaPorEstado(envios: readonly MobileShipment[]): Array<{ clase: string; total: number; texto: string; cajas: number[] }> {
  return EN_CURSO.map(([estado, clase, texto]) => {
    const total = envios.filter(({ status }) => status === estado).length;
    return { clase, total, texto: `${total} ${texto(total)}`, cajas: Array.from({ length: total }, (_, i) => i) };
  }).filter(({ total }) => total > 0);
}
