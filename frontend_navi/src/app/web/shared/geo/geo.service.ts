import { Injectable, inject } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { countryName } from '../ui/format';
import { coordenadaValida, leerCoordenada, redondearCoordenada } from '../../../shared/geo/coordenadas';
import { distanciaKm, envolver, recorridoDesdePosicion, largoKm, resolverRuta, rutaDeReferencia } from './geo-math';
import type { DatosCalorApi, PuntoCalor } from './geo-calor';
import { esImagenLugar } from './geo-lugares';
import {
  filtrosEvento, fuentesPosicion, puntosRespaldo, tiposPunto, type FiltroEvento, type FuentePosicion, type BorradorPunto, type Contenedor, type Coordenada, type EventoGeo, type GeoPunto, type PuertoCatalogo,
  type TipoEventoGeo, type TipoPunto, type ViajeMapa,
} from './geo.models';

const claveLocal = 'naviport.geo.local-points';

/** Sin red o con el servidor caído la demo sigue con datos locales; un 4xx (permisos, validación) sí se informa. */
export function esFallaDeConexion(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

const texto = (valor: unknown, defecto = ''): string => typeof valor === 'string' ? valor : defecto;
const numero = (valor: unknown, defecto = 0): number => typeof valor === 'number' && Number.isFinite(valor) ? valor : defecto;
const idDe = (valor: unknown): string => isRecord(valor) ? texto(valor['_id']) || texto(valor['id']) : texto(valor);

const coordenadas = (ubicacion: unknown): Coordenada | null => leerCoordenada(ubicacion);

export function leerPunto(dato: Record<string, unknown>): GeoPunto | null {
  const tipo = dato['tipo'] as TipoPunto;
  if (!tiposPunto.includes(tipo) || !coordenadaValida(dato['lng'], dato['lat'])) return null;
  const lat = dato['lat'] as number;
  const lng = dato['lng'] as number;
  return {
    id: texto(dato['id']), nombre: texto(dato['nombre'], 'Sin nombre'), codigo: texto(dato['codigo']) || null, tipo,
    lat, lng, radioKm: numero(dato['radioKm']), notas: texto(dato['notas']) || null,
    actualizado: texto(dato['actualizado']) || null,
    imagen: esImagenLugar(dato['imagen']) ? dato['imagen'] : null,
    zona: leerAnillo(dato['zona']),
  };
}

/** Anillo [[lng, lat], …] de la API, o `null` si no viene o no tiene la forma esperada. */
function leerAnillo(valor: unknown): Coordenada[] | null {
  if (!Array.isArray(valor) || valor.length < 4) return null;
  const anillo = valor.filter((par): par is Coordenada => Array.isArray(par) && coordenadaValida(par[0], par[1]));
  return anillo.length === valor.length ? anillo.map(([lng, lat]) => [lng, lat] as Coordenada) : null;
}

/** MMSI de referencia (9 dígitos, prefijo de Ecuador) derivado del IMO: la API no lo almacena. */
export function mmsiDesdeImo(imo: string): string {
  const digitos = imo.replace(/\D/gu, '').padStart(7, '0').slice(-6);
  return '735' + digitos;
}

/** Avance inicial: la última posición reportada, si existe; si no, la fracción del tiempo previsto ya transcurrida. */
function avanceInicial(estado: string, ruta: Coordenada[], fechas: Record<string, unknown>, ultima: Coordenada | null, ahora: number): number {
  if (estado === 'finalizado') return 1;
  if (estado === 'programado') return 0;
  const total = largoKm(ruta);
  if (ultima && total > 0) return Math.min(0.97, Math.max(0.02, recorridoDesdePosicion(ruta, ultima) / total));
  const salida = Date.parse(texto(fechas['salida']));
  const llegada = Date.parse(texto(fechas['llegadaEstimada']));
  if (Number.isFinite(salida) && Number.isFinite(llegada) && llegada > salida) {
    return Math.min(0.95, Math.max(0.05, (ahora - salida) / (llegada - salida)));
  }
  return 0.4;
}

/** Fuente y hora de la última posición guardada; sin posición, la del horario (o el puerto si aún no zarpa). */
function posicionDe(dato: Record<string, unknown>, estado: string): ViajeMapa['posicion'] {
  const ultima = isRecord(dato['ultimaPosicion']) ? dato['ultimaPosicion'] : null;
  if (ultima && coordenadas(ultima)) {
    const fuente = texto(ultima['fuente']) as FuentePosicion;
    return { fuente: fuentesPosicion.includes(fuente) ? fuente : 'registrada', actualizada: texto(ultima['timestamp']) || texto(dato['updatedAt']) || null };
  }
  return { fuente: estado === 'programado' ? 'inicial' : 'horario', actualizada: null };
}

/** Punto del historial de posiciones (`GET /geo/flota/:viajeId/historial`). */
export interface PuntoHistorial {
  lng: number;
  lat: number;
  fuente: 'telemetria' | 'simulador';
  registradaEn: string;
}

/** Viaje de la API → viaje del mapa; los que no traen puertos con coordenadas no se pueden dibujar. */
export function leerViaje(dato: Record<string, unknown>, ahora = Date.now()): ViajeMapa | null {
  const origen = dato['origenId'];
  const destino = dato['destinoId'];
  // Los viajes finalizados son historial: el mapa en vivo muestra solo la flota activa o por zarpar.
  if (!isRecord(origen) || !isRecord(destino) || dato['estado'] === 'finalizado') return null;
  const desde = coordenadas(origen['ubicacion']);
  const hasta = coordenadas(destino['ubicacion']);
  if (!desde || !hasta) return null;
  const buque = isRecord(dato['buqueId']) ? dato['buqueId'] : {};
  const ruta = resolverRuta(
    { nombre: texto(origen['nombre']), lng: desde[0], lat: desde[1] },
    { nombre: texto(destino['nombre']), lng: hasta[0], lat: hasta[1] },
  );
  const estado = texto(dato['estado'], 'programado');
  const carga = isRecord(dato['resumenCarga']) ? dato['resumenCarga'] : {};
  const imo = texto(buque['imo']);
  return {
    id: idDe(dato) || texto(dato['codigo']),
    codigo: texto(dato['codigo'], 'Viaje'),
    buque: texto(buque['nombre'], 'Buque sin nombre'),
    imo: imo || '—',
    mmsi: imo ? mmsiDesdeImo(imo) : '—',
    bandera: texto(buque['bandera'], '—'),
    origen: texto(origen['nombre'], 'Origen'),
    destino: texto(destino['nombre'], 'Destino'),
    estadoViaje: estado,
    ruta: ruta.puntos,
    rutaReferencia: ruta.nombre,
    rutaEstimada: !rutaDeReferencia(texto(origen['nombre']), texto(destino['nombre'])),
    posicion: posicionDe(dato, estado),
    avanceInicial: avanceInicial(estado, ruta.puntos, isRecord(dato['fechas']) ? dato['fechas'] : {}, coordenadas(dato['ultimaPosicion']), ahora),
    velocidadNudos: numero(dato['velocidadNudos']) || (estado === 'retrasado' ? 11 : 17),
    contenedores: numero(carga['contenedores']),
    toneladas: numero(carga['toneladas']),
    demo: false,
  };
}

const puertoDemo = {
  shanghai: { nombre: 'Shanghái', lng: 121.97, lat: 30.62 },
  miami: { nombre: 'Miami', lng: -80.1, lat: 25.76 },
  guayaquil: { nombre: 'Guayaquil', lng: -79.88, lat: -2.25 },
  callao: { nombre: 'Callao', lng: -77.15, lat: -12.05 },
};

function viajeDemo(
  id: string, buque: string, imo: string, origen: keyof typeof puertoDemo, destino: keyof typeof puertoDemo,
  estado: string, avance: number, nudos: number, contenedores: number,
): ViajeMapa {
  const ruta = resolverRuta(puertoDemo[origen], puertoDemo[destino]);
  return {
    id, codigo: id.toUpperCase(), buque, imo, mmsi: mmsiDesdeImo(imo), bandera: 'Ecuador', origen: puertoDemo[origen].nombre,
    destino: puertoDemo[destino].nombre, estadoViaje: estado, ruta: ruta.puntos, rutaReferencia: ruta.nombre,
    rutaEstimada: !rutaDeReferencia(puertoDemo[origen].nombre, puertoDemo[destino].nombre), posicion: { fuente: 'demo', actualizada: null }, avanceInicial: avance,
    velocidadNudos: nudos, contenedores, toneladas: contenedores * 14, demo: true,
  };
}

/** Flota de demostración: se usa solo si la API no responde o no tiene viajes con puertos ubicados. */
export function viajesDemo(): ViajeMapa[] {
  return [
    viajeDemo('demo-pac-01', 'MSC Pacífico Austral', '9812345', 'shanghai', 'guayaquil', 'en_ruta', 0.46, 18.5, 1840),
    viajeDemo('demo-car-02', 'Navi Caribe Express', '9734561', 'miami', 'guayaquil', 'en_ruta', 0.31, 16, 620),
    viajeDemo('demo-ret-03', 'Andes Reefer', '9658820', 'guayaquil', 'miami', 'retrasado', 0.58, 10.5, 410),
    viajeDemo('demo-cal-04', 'Galápagos Trader', '9701177', 'guayaquil', 'callao', 'programado', 0, 14, 280),
  ];
}

function contenedoresDemo(viaje: ViajeMapa): Contenedor[] {
  const prefijo = viaje.buque.replace(/[^A-Z]/gu, '').padEnd(3, 'X').slice(0, 3) + 'U';
  return Array.from({ length: 4 }, (_, indice) => ({
    codigo: `${prefijo}${String(1_204_330 + indice * 7_919).padStart(7, '0')}`,
    tipo: indice % 2 ? 'Refrigerado' : 'Seco',
    pesoToneladas: 18 + indice * 3,
  }));
}

export interface FlotaCargada {
  viajes: ViajeMapa[];
  contenedores: Map<string, Contenedor[]>;
  enLinea: boolean;
}

/** Puntos, geocercas y flota del mapa contra la API, con respaldo local cuando el servidor no está disponible. */
@Injectable({ providedIn: 'root' })
export class GeoService {
  private readonly api = inject(SessionApi);

  async puntos(signal?: AbortSignal): Promise<{ puntos: GeoPunto[]; enLinea: boolean }> {
    try {
      const datos = await this.api.list('geo/puntos', signal);
      return { puntos: [...datos.map(leerPunto).filter((p): p is GeoPunto => p !== null), ...this.locales()], enLinea: true };
    } catch (error) {
      if (!esFallaDeConexion(error)) throw error;
      return { puntos: [...puntosRespaldo, ...this.locales()], enLinea: false };
    }
  }

  /** Catálogo general de puertos (solo lectura); vacío si no hay conexión. */
  async catalogo(signal?: AbortSignal): Promise<PuertoCatalogo[]> {
    try {
      const datos = await this.api.list('puertos', signal);
      return datos.flatMap(dato => {
        const coord = coordenadas(dato['ubicacion']);
        return coord ? [{ id: idDe(dato), nombre: texto(dato['nombre']), pais: countryName(texto(dato['pais'])), lng: coord[0], lat: coord[1] }] : [];
      });
    } catch {
      return [];
    }
  }

  async flota(signal?: AbortSignal): Promise<FlotaCargada> {
    try {
      const [datos, cargas] = await Promise.all([this.api.list('viajes', signal), this.api.list('cargas', signal).catch(() => [])]);
      const viajes = datos.map(dato => leerViaje(dato)).filter((v): v is ViajeMapa => v !== null);
      if (!viajes.length) return this.flotaDemo(true);
      const contenedores = new Map<string, Contenedor[]>();
      for (const carga of cargas) {
        const viajeId = idDe(carga['viajeId']);
        if (!viajeId) continue;
        const lista = contenedores.get(viajeId) ?? [];
        lista.push({ codigo: texto(carga['codigoContenedor'], '—'), tipo: texto(carga['tipo'], 'Seco'), pesoToneladas: numero(carga['pesoToneladas']) });
        contenedores.set(viajeId, lista);
      }
      return { viajes, contenedores, enLinea: true };
    } catch (error) {
      if (!esFallaDeConexion(error)) throw error;
      return this.flotaDemo(false);
    }
  }

  private flotaDemo(enLinea: boolean): FlotaCargada {
    const viajes = viajesDemo();
    return { viajes, contenedores: new Map(viajes.map(viaje => [viaje.id, contenedoresDemo(viaje)])), enLinea };
  }

  /** Crea el punto en la API; sin conexión lo guarda en este navegador y lo marca como local. */
  async crearPunto(borrador: BorradorPunto): Promise<GeoPunto> {
    try {
      const dato = await this.api.call('geo/puntos', { method: 'POST', body: this.cuerpo(borrador) });
      const punto = isRecord(dato) ? leerPunto(dato) : null;
      if (!punto) throw new ApiError('La respuesta del servidor no tiene el formato esperado.', 0);
      return punto;
    } catch (error) {
      if (!esFallaDeConexion(error)) throw error;
      const punto: GeoPunto = { ...this.cuerpo(borrador), codigo: borrador.codigo || null, notas: borrador.notas || null,
        id: 'local-' + crypto.randomUUID(), actualizado: new Date().toISOString(), local: true };
      this.guardarLocales([...this.locales(), punto]);
      return punto;
    }
  }

  async actualizarPunto(punto: GeoPunto, cambios: Partial<BorradorPunto>): Promise<GeoPunto> {
    const siguiente: GeoPunto = {
      ...punto, ...cambios, codigo: cambios.codigo === undefined ? punto.codigo : cambios.codigo || null,
      imagen: cambios.imagen === undefined ? punto.imagen : cambios.imagen,
      zona: cambios.zona === undefined ? punto.zona : cambios.zona,
      notas: cambios.notas === undefined ? punto.notas : cambios.notas || null, actualizado: new Date().toISOString(),
    };
    if (punto.local || punto.id.startsWith('seed-')) {
      if (punto.local) this.guardarLocales(this.locales().map(item => item.id === punto.id ? siguiente : item));
      return siguiente;
    }
    const cuerpo: Record<string, unknown> = { ...cambios };
    if (cuerpo['lng'] !== undefined) cuerpo['lng'] = envolver(cuerpo['lng'] as number);
    if (cuerpo['codigo'] === '') delete cuerpo['codigo'];
    if (cuerpo['notas'] === '') delete cuerpo['notas'];
    const dato = await this.api.call('geo/puntos/' + encodeURIComponent(punto.id), { method: 'PATCH', body: cuerpo });
    return (isRecord(dato) ? leerPunto(dato) : null) ?? siguiente;
  }

  async eliminarPunto(punto: GeoPunto): Promise<void> {
    if (punto.local) {
      this.guardarLocales(this.locales().filter(item => item.id !== punto.id));
      return;
    }
    if (punto.id.startsWith('seed-')) return;
    await this.api.call('geo/puntos/' + encodeURIComponent(punto.id), { method: 'DELETE' });
  }

  /** Última posición en vivo (Redis). Es un reporte de telemetría: si falla, la simulación sigue. */
  async reportarPosicion(viajeId: string, posicion: { lat: number; lng: number; rumbo: number; velocidadNudos: number; avance: number }): Promise<boolean> {
    try {
      await this.api.call('geo/flota/' + encodeURIComponent(viajeId) + '/posicion', {
        method: 'PUT',
        body: { ...posicion, lat: redondearCoordenada(posicion.lat), lng: redondearCoordenada(envolver(posicion.lng)), rumbo: Math.round(posicion.rumbo) % 360, simulado: true },
      });
      return true;
    } catch {
      return false;
    }
  }

  async registrarEvento(evento: { tipo: 'geocerca_entrada' | 'geocerca_salida' | 'desvio'; detalle: string; puntoId?: string; viajeId?: string; lat: number; lng: number }): Promise<void> {
    const cuerpo = { ...evento, lng: envolver(evento.lng) };
    if (cuerpo.puntoId && !/^[a-f\d]{24}$/iu.test(cuerpo.puntoId)) delete cuerpo.puntoId;
    await this.api.call('geo/eventos', { method: 'POST', body: cuerpo }).catch(() => undefined);
  }

  async eventos(signal?: AbortSignal, filtro: FiltroEvento = 'todos'): Promise<EventoGeo[]> {
    const tipos = filtrosEvento[filtro].tipos;
    try {
      const datos = await this.api.list(`geo/eventos?limite=60${tipos.length ? '&tipos=' + tipos.join(',') : ''}`, signal);
      return datos.map(dato => ({
        id: idDe(dato), tipo: texto(dato['tipo']) as TipoEventoGeo, detalle: texto(dato['detalle']),
        usuarioNombre: texto(dato['usuario']) || null, fecha: texto(dato['fecha']),
        lat: typeof dato['lat'] === 'number' ? dato['lat'] : null, lng: typeof dato['lng'] === 'number' ? dato['lng'] : null,
        viajeId: texto(dato['viajeId']) || null, puntoId: texto(dato['puntoId']) || null,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Posiciones guardadas del viaje en orden cronológico (las más recientes, hasta 500). Solo los viajes de la API
   * tienen historial: la flota demo y los errores devuelven `null`, y el mapa simplemente no dibuja la capa.
   */
  async historial(viajeId: string, signal?: AbortSignal): Promise<PuntoHistorial[] | null> {
    if (!/^[a-f\d]{24}$/iu.test(viajeId)) return null;
    try {
      const dato = await this.api.call(`geo/flota/${encodeURIComponent(viajeId)}/historial`, { signal });
      const puntos = isRecord(dato) && Array.isArray(dato['puntos']) ? dato['puntos'] : [];
      return puntos.filter(isRecord).flatMap(punto => coordenadaValida(punto['lng'], punto['lat'])
        ? [{
          lng: punto['lng'] as number, lat: punto['lat'] as number, registradaEn: texto(punto['registradaEn']),
          fuente: punto['fuente'] === 'telemetria' ? 'telemetria' as const : 'simulador' as const,
        }]
        : []);
    } catch {
      return null;
    }
  }

  /** Eventos agregados y posiciones de la flota para el mapa de calor; `null` sin conexión. */
  async calor(signal?: AbortSignal, dias = 30): Promise<DatosCalorApi | null> {
    try {
      const dato = await this.api.call(`geo/calor?dias=${dias}`, { signal });
      if (!isRecord(dato)) return null;
      const puntos = (valor: unknown): PuntoCalor[] => Array.isArray(valor)
        ? valor.filter(isRecord).flatMap(item => {
          const { lat, lng, peso } = item;
          return typeof lat === 'number' && typeof lng === 'number' && typeof peso === 'number' ? [{ lat, lng, peso }] : [];
        })
        : [];
      return { eventos: puntos(dato['eventos']), flota: puntos(dato['flota']), totalEventos: numero(dato['totalEventos']) };
    } catch {
      return null;
    }
  }

  private cuerpo(borrador: BorradorPunto): Omit<GeoPunto, 'id' | 'actualizado' | 'codigo' | 'notas'> & { codigo?: string; notas?: string } {
    return {
      nombre: borrador.nombre.trim(), tipo: borrador.tipo, lat: borrador.lat, lng: envolver(borrador.lng), radioKm: borrador.radioKm,
      ...(borrador.codigo.trim() ? { codigo: borrador.codigo.trim().toUpperCase() } : {}),
      ...(borrador.notas.trim() ? { notas: borrador.notas.trim() } : {}),
      ...(borrador.imagen ? { imagen: borrador.imagen } : {}),
      ...(borrador.zona ? { zona: borrador.zona } : {}),
    };
  }

  private locales(): GeoPunto[] {
    try {
      const guardado: unknown = JSON.parse(localStorage.getItem(claveLocal) ?? '[]');
      return Array.isArray(guardado)
        ? guardado.filter(isRecord).flatMap(dato => {
          const punto = leerPunto(dato);
          return punto ? [{ ...punto, local: true }] : [];
        })
        : [];
    } catch {
      return [];
    }
  }

  private guardarLocales(puntos: GeoPunto[]): void {
    localStorage.setItem(claveLocal, JSON.stringify(puntos));
  }
}

/** Geocerca más cercana con radio, para describir dónde está un buque. */
export function geocercaCercana(puntos: readonly GeoPunto[], posicion: Coordenada): { punto: GeoPunto; km: number } | null {
  let mejor: { punto: GeoPunto; km: number } | null = null;
  for (const punto of puntos) {
    const km = distanciaKm(posicion, [punto.lng, punto.lat]);
    if (!mejor || km < mejor.km) mejor = { punto, km };
  }
  return mejor;
}
