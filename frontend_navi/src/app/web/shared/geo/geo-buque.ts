import { dentroDeZona } from './geo-dibujo';
import { dentroDeGeocerca, desplazar, desvioKm, largoKm, nudosAKmh, posicionEn, tramoEntre, tramos } from './geo-math';
import { etiquetasFuente, fuentesNoReales, type Coordenada, type EstadoMapa, type FuentePosicion, type GeoPunto, type ViajeMapa } from './geo.models';

/** Buque en pantalla: parte de la última posición conocida y el simulador lo va moviendo. */
export interface Buque {
  viaje: ViajeMapa;
  totalKm: number;
  /** Kilómetros recorridos según la última posición real (o el horario): lo que sigue es simulación. */
  inicialKm: number;
  recorridoKm: number;
  coord: Coordenada;
  rumbo: number;
  /** Separación lateral simulada respecto a la ruta (km); 0 = en ruta. */
  desvioLateral: number;
  estado: EstadoMapa;
  geocercas: Set<string>;
  ultimoReporte: number;
}

/** Distancia a la ruta desde la que un buque cuenta como desviado. */
export const umbralDesvioKm = 50;

export function crearBuque(viaje: ViajeMapa, puntos: readonly GeoPunto[]): Buque {
  const totalKm = largoKm(viaje.ruta);
  const inicialKm = totalKm * viaje.avanceInicial;
  const buque: Buque = {
    viaje, totalKm, inicialKm, recorridoKm: inicialKm, coord: viaje.ruta[0], rumbo: 0, desvioLateral: 0,
    estado: 'transito', geocercas: new Set(), ultimoReporte: 0,
  };
  ubicar(buque);
  // Las geocercas en las que ya está al cargar no generan alerta: solo los cruces durante la simulación.
  buque.geocercas = geocercasEn(puntos, buque.coord);
  return buque;
}

/** Recalcula posición, rumbo y estado a partir de lo recorrido y del desvío. */
export function ubicar(buque: Buque): void {
  const { coord, rumbo } = posicionEn(buque.viaje.ruta, buque.recorridoKm);
  buque.rumbo = rumbo;
  buque.coord = buque.desvioLateral ? desplazar(coord, (rumbo + 90) % 360, buque.desvioLateral) : coord;
  buque.estado = estadoDe(buque);
}

export function avanzar(buque: Buque, horas: number): void {
  buque.recorridoKm = Math.min(buque.totalKm, buque.recorridoKm + nudosAKmh(buque.viaje.velocidadNudos) * horas);
  ubicar(buque);
}

export const llego = (buque: Buque): boolean => buque.recorridoKm >= buque.totalKm - 0.5;
export const enMovimiento = (buque: Buque): boolean => buque.estado !== 'puerto';

function estadoDe(buque: Buque): EstadoMapa {
  if (buque.desvioLateral && desvioKm(buque.viaje.ruta, buque.coord) > umbralDesvioKm) return 'desviado';
  if (buque.viaje.estadoViaje === 'finalizado' || buque.viaje.estadoViaje === 'programado' || llego(buque)) return 'puerto';
  return buque.viaje.estadoViaje === 'retrasado' ? 'demorado' : 'transito';
}

/** Lo que avanzó la simulación (o el desvío simulado) manda sobre la fuente de la última posición real. */
export function fuenteDe(buque: Buque): FuentePosicion {
  return buque.recorridoKm - buque.inicialKm > 0.5 || buque.desvioLateral ? 'simulador' : buque.viaje.posicion.fuente;
}

/** La ruta en tres partes: lo recorrido de verdad, lo que añadió la simulación y lo que falta. */
export function tramosDe(buque: Buque): { recorrido: Coordenada[]; simulado: Coordenada[]; pendiente: Coordenada[] } {
  const real = Math.min(buque.inicialKm, buque.recorridoKm);
  const recorrido = tramos(buque.viaje.ruta, real).recorrido;
  const simulado = tramoEntre(buque.viaje.ruta, real, buque.recorridoKm);
  // La estela termina en la posición real (incluido el desvío) para que no quede despegada del buque.
  const final = buque.desvioLateral ? [buque.coord] : [];
  if (simulado.length > 1) simulado.push(...final);
  else if (recorrido.length > 1) recorrido.push(...final);
  return { recorrido, simulado, pendiente: tramos(buque.viaje.ruta, buque.recorridoKm).proyectado };
}

/** Datos del buque para la lista del panel y las fichas. */
export function resumenBuque(buque: Buque) {
  const avance = buque.totalKm ? buque.recorridoKm / buque.totalKm : 1;
  const fuente = fuenteDe(buque);
  return {
    id: buque.viaje.id, nombre: buque.viaje.buque, codigo: buque.viaje.codigo, origen: buque.viaje.origen, destino: buque.viaje.destino,
    estado: buque.estado, avance: Math.round(avance * 100), velocidad: enMovimiento(buque) ? buque.viaje.velocidadNudos : 0,
    demo: buque.viaje.demo, fuente, fuenteTexto: etiquetasFuente[fuente], fuenteNoReal: fuentesNoReales.has(fuente),
  };
}

/** Una zona poligonal sustituye al círculo del radio. */
export function dentroDe(punto: GeoPunto, coord: Coordenada): boolean {
  return punto.zona ? dentroDeZona(punto.zona, coord) : dentroDeGeocerca(coord, [punto.lng, punto.lat], punto.radioKm);
}

/** Identificadores de los puntos cuya geocerca contiene esta posición. */
export function geocercasEn(puntos: readonly GeoPunto[], coord: Coordenada): Set<string> {
  return new Set(puntos.filter(punto => dentroDe(punto, coord)).map(punto => punto.id));
}
