import { Injectable, inject } from '@angular/core';
import { ApiError, SessionApi } from '../api/session-api';
import { isRecord } from '../api/web-api';
import { countryName } from '../ui/format';
import { coordenadaValida, redondearCoordenada } from '../../../shared/geo/coordenadas';
import { esImagenLugar } from './geo-lugares';
import { alinear, alMismoMundo, envolver } from './geo-math';
import {
  estadosMar, filtrosEvento, tiposPunto, type BorradorPunto, type Clima, type Coordenada, type EstadoMapa, type EstadoMar, type EventoGeo, type FiltroEvento, type GeoPunto,
  type OrigenPosicion, type Panorama, type PuertoMapa, type PuertoPanorama, type Riesgo, type TipoEventoGeo, type TipoPunto, type ViajeMapa,
} from './geo.models';

type Dato = Record<string, unknown>;
const texto = (valor: unknown, defecto = ''): string => typeof valor === 'string' ? valor : defecto;
const numero = (valor: unknown, defecto = 0): number => typeof valor === 'number' && Number.isFinite(valor) ? valor : defecto;
const registro = (valor: unknown): Dato => isRecord(valor) ? valor : {};
const lista = (valor: unknown): Dato[] => Array.isArray(valor) ? valor.filter(isRecord) : [];
const fecha = (valor: unknown): number | null => {
  const tiempo = Date.parse(texto(valor));
  return Number.isFinite(tiempo) ? tiempo : null;
};
const malFormato = () => new ApiError('La respuesta del servidor no tiene el formato esperado.', 0);

export function leerPunto(dato: Dato): GeoPunto | null {
  const tipo = dato['tipo'] as TipoPunto;
  if (!tiposPunto.includes(tipo) || !coordenadaValida(dato['lng'], dato['lat'])) return null;
  return {
    id: texto(dato['id']), nombre: texto(dato['nombre'], 'Sin nombre'), codigo: texto(dato['codigo']) || null, tipo,
    lat: dato['lat'] as number, lng: dato['lng'] as number, radioKm: numero(dato['radioKm']), notas: texto(dato['notas']) || null,
    actualizado: texto(dato['actualizado']) || null, imagen: esImagenLugar(dato['imagen']) ? dato['imagen'] : null, zona: leerAnillo(dato['zona']),
  };
}

/** Anillo [[lng, lat], …] de la API, o `null` si no viene o no tiene la forma esperada. */
function leerAnillo(valor: unknown): Coordenada[] | null {
  if (!Array.isArray(valor) || valor.length < 4) return null;
  const anillo = valor.filter((par): par is Coordenada => Array.isArray(par) && coordenadaValida(par[0], par[1]));
  return anillo.length === valor.length ? anillo.map(([lng, lat]) => [lng, lat] as Coordenada) : null;
}

const leerPuerto = (valor: unknown): PuertoMapa => {
  const dato = registro(valor);
  return { id: texto(dato['id']), nombre: texto(dato['nombre'], 'Puerto'), ciudad: texto(dato['ciudad']) || texto(dato['nombre'], 'Puerto'), pais: countryName(texto(dato['pais'])), lng: numero(dato['lng']), lat: numero(dato['lat']) };
};

/** Viaje de la API → viaje del mapa; sin ruta o sin fechas no se puede dibujar. */
export function leerViaje(dato: Dato): ViajeMapa | null {
  const trazado = registro(dato['ruta']);
  const puntos = Array.isArray(trazado['puntos']) ? (trazado['puntos'] as unknown[]).filter((p): p is Coordenada => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) : [];
  const [salida, llegadaPrevista] = [fecha(dato['salida']), fecha(dato['llegadaPrevista'])];
  if (puntos.length < 2 || salida === null || llegadaPrevista === null) return null;
  const ruta = alMismoMundo(puntos);
  const [posicion, buque, carga] = [registro(dato['posicion']), registro(dato['buque']), registro(dato['carga'])];
  return {
    id: texto(dato['id']), codigo: texto(dato['codigo'], 'Viaje'), estado: texto(dato['estado'], 'navegando') as EstadoMapa,
    buque: { nombre: texto(buque['nombre'], 'Buque'), imo: texto(buque['imo']), tipo: texto(buque['tipo']), bandera: texto(buque['bandera']), capitan: texto(buque['capitan']) },
    origen: leerPuerto(dato['origen']), destino: leerPuerto(dato['destino']),
    salida, llegadaPrevista, llegadaReal: fecha(dato['llegadaReal']), llegadaCalculada: fecha(dato['llegadaCalculada']),
    diferenciaHoras: typeof dato['diferenciaHoras'] === 'number' ? dato['diferenciaHoras'] : null, riesgo: (texto(dato['riesgo']) || null) as Riesgo | null,
    ruta, nombreRuta: texto(trazado['nombre']), rutaKm: numero(trazado['km']),
    posicion: {
      coord: alinear(ruta, [numero(posicion['lng']), numero(posicion['lat'])]), rumbo: numero(posicion['rumbo']), origen: texto(posicion['origen'], 'horario') as OrigenPosicion,
      reportada: fecha(posicion['reportada']), sinSenal: posicion['sinSenal'] === true, desvioKm: numero(posicion['desvioKm']), fueraDeRuta: posicion['fueraDeRuta'] === true,
    },
    recorridoKm: numero(dato['recorridoKm']), nudos: numero(dato['nudos']),
    zonas: lista(dato['geocercas']).map(zona => ({ id: texto(zona['id']), nombre: texto(zona['nombre']), tipo: texto(zona['tipo']) as TipoPunto })),
    carga: {
      contenedores: numero(carga['contenedores']), toneladas: numero(carga['toneladas']), registradas: numero(carga['registradas']),
      clientes: Array.isArray(carga['clientes']) ? carga['clientes'].filter((c): c is string => typeof c === 'string') : [],
      muestra: lista(carga['muestra']).map(item => ({ codigo: texto(item['codigo'], 'Sin código'), tipo: texto(item['tipo']), toneladas: numero(item['toneladas']) })),
    },
    incidentes: lista(dato['incidentes']).map(item => ({
      id: texto(item['id']), tipo: texto(item['tipo']), gravedad: texto(item['gravedad']), descripcion: texto(item['descripcion']), fecha: fecha(item['fecha']),
    })),
  };
}

function leerActividad(dato: Dato): PuertoPanorama {
  const movimientos = (valor: unknown, lugar: string) => lista(valor).map(item => ({
    viajeId: texto(item['viajeId']), codigo: texto(item['codigo']), buque: texto(item['buque']), lugar: texto(item[lugar]), fecha: fecha(item['fecha']), riesgo: (texto(item['riesgo']) || null) as Riesgo | null,
  }));
  return { ...leerPuerto(dato), codigo: texto(dato['codigo']) || null, llegan: movimientos(dato['llegan'], 'desde'), salen: movimientos(dato['salen'], 'hacia') };
}

/** Datos del mapa contra la API. */
@Injectable({ providedIn: 'root' })
export class GeoService {
  private readonly api = inject(SessionApi);

  async panorama(signal?: AbortSignal): Promise<Panorama> {
    const dato = await this.api.call('geo/panorama', { signal });
    if (!isRecord(dato)) throw malFormato();
    return {
      generado: fecha(dato['generado']) ?? Date.now(),
      viajes: lista(dato['viajes']).map(leerViaje).filter((v): v is ViajeMapa => v !== null),
      puertos: lista(dato['puertos']).map(leerActividad),
    };
  }

  /** Olas y viento en la ruta de cada buque. Es un extra: si falla, el mapa sigue sin él. */
  async clima(viajes: readonly ViajeMapa[], signal?: AbortSignal): Promise<Clima> {
    try {
      const dato = registro(await this.api.call('geo/clima', { signal }));
      const rutas = new Map(viajes.map(viaje => [viaje.id, viaje.ruta]));
      return {
        disponible: dato['disponible'] === true,
        puntos: lista(dato['puntos']).flatMap(punto => {
          const ruta = rutas.get(texto(punto['viajeId']));
          const estado = texto(punto['estado']) as EstadoMar;
          const hora = fecha(punto['hora']);
          if (!ruta || hora === null || !estadosMar.includes(estado)) return [];
          return [{ viajeId: texto(punto['viajeId']), coord: alinear(ruta, [numero(punto['lng']), numero(punto['lat'])]), hora, olasM: numero(punto['olasM']), vientoNudos: numero(punto['vientoNudos']), estado }];
        }),
      };
    } catch {
      return { disponible: false, puntos: [] };
    }
  }

  async puntos(signal?: AbortSignal): Promise<GeoPunto[]> {
    return (await this.api.list('geo/puntos', signal)).map(leerPunto).filter((p): p is GeoPunto => p !== null);
  }

  async crearPunto(borrador: BorradorPunto): Promise<GeoPunto> {
    const cuerpo = {
      nombre: borrador.nombre.trim(), tipo: borrador.tipo, lat: borrador.lat, lng: redondearCoordenada(envolver(borrador.lng)), radioKm: borrador.radioKm,
      ...(borrador.codigo.trim() ? { codigo: borrador.codigo.trim().toUpperCase() } : {}),
      ...(borrador.notas.trim() ? { notas: borrador.notas.trim() } : {}),
      ...(borrador.imagen ? { imagen: borrador.imagen } : {}),
      ...(borrador.zona ? { zona: borrador.zona } : {}),
    };
    const dato = await this.api.call('geo/puntos', { method: 'POST', body: cuerpo });
    const punto = isRecord(dato) ? leerPunto(dato) : null;
    if (!punto) throw malFormato();
    return punto;
  }

  async actualizarPunto(punto: GeoPunto, cambios: Partial<BorradorPunto>): Promise<GeoPunto> {
    const cuerpo: Dato = { ...cambios };
    if (cambios.lng !== undefined) cuerpo['lng'] = redondearCoordenada(envolver(cambios.lng));
    if (cuerpo['codigo'] === '') delete cuerpo['codigo'];
    if (cuerpo['notas'] === '') delete cuerpo['notas'];
    const dato = await this.api.call('geo/puntos/' + encodeURIComponent(punto.id), { method: 'PATCH', body: cuerpo });
    const actualizado = isRecord(dato) ? leerPunto(dato) : null;
    if (!actualizado) throw malFormato();
    return actualizado;
  }

  async eliminarPunto(punto: GeoPunto): Promise<void> {
    await this.api.call('geo/puntos/' + encodeURIComponent(punto.id), { method: 'DELETE' });
  }

  async eventos(filtro: FiltroEvento, signal?: AbortSignal): Promise<EventoGeo[]> {
    const { tipos } = filtrosEvento[filtro];
    const datos = await this.api.list(`geo/eventos?limite=60${tipos.length ? '&tipos=' + tipos.join(',') : ''}`, signal);
    return datos.map(dato => ({
      id: texto(dato['id']), tipo: texto(dato['tipo']) as TipoEventoGeo, detalle: texto(dato['detalle']), usuarioNombre: texto(dato['usuario']) || null,
      fecha: texto(dato['fecha']), lat: typeof dato['lat'] === 'number' ? dato['lat'] : null, lng: typeof dato['lng'] === 'number' ? dato['lng'] : null,
    }));
  }
}
