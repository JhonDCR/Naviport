import { fechaCorta } from '../../shared/fecha-corta.pipe';
import { sinDemo } from '../demo.pipe';
import { fechaBreve, fraseLlegada, miles } from '../llegada';
import { MobileShipment } from '../mobile.models';
import { puerto } from '../puertos';

/** Cálculos de presentación de los paneles de Operador: no piden ni cambian datos. */

const MINUTO = 60_000;
const DIA = 1440;
/** Guayaquil es UTC-5 todo el año. */
const minutoDelDia = (ms: number) => (((Math.floor(ms / MINUTO) - 300) % DIA) + DIA) % DIA;

// ── Turno ──

export interface TurnoActivo {
  horarioAsignado?: string;
  fechaInicio?: string;
  escaneosRealizados?: number;
  incidentesReportados?: number;
}

export interface VistaTurno {
  estado: 'activo' | 'vencido';
  titular: string;
  /** Parte cumplida (0..1) de cada hora del turno; vacío si no hay horario. */
  horas: number[];
}

/** «08:00 - 16:00» en minutos desde medianoche; `null` si no se entiende. */
function leerHorario(horario = ''): { inicio: number; fin: number } | null {
  const [, h1, m1, h2, m2] = /^\s*(\d{1,2}):(\d{2})\s*[-–—a]+\s*(\d{1,2}):(\d{2})\s*$/.exec(horario) ?? [];
  if (h1 === undefined || +h1 > 24 || +h2 > 24 || +m1 > 59 || +m2 > 59) return null;
  return { inicio: (+h1 * 60 + +m1) % DIA, fin: (+h2 * 60 + +m2) % DIA };
}

/** «08:00 – 16:00», o el texto tal cual si tiene otra forma. */
export function horarioVisible(horario = ''): string {
  return leerHorario(horario) ? horario.trim().replace(/\s*[-–—a]+\s*/, ' – ') : horario.trim();
}

function duracion(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  const texto = [h ? `${h} h` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
  return `${minutos === 60 || minutos === 1 ? 'Queda' : 'Quedan'} ${texto}`;
}

/**
 * Tiempo que queda del turno según su horario. Un turno que cruza la medianoche («20:00 - 04:00») se mide igual;
 * si el horario ya acabó desde que empezó el turno, está vencido aunque siga abierto en el servidor.
 */
export function vistaTurno(turno: TurnoActivo, ahora = new Date()): VistaTurno {
  const horario = leerHorario(turno.horarioAsignado);
  if (!horario) return { estado: 'activo', titular: 'Turno en curso', horas: [] };
  const ms = ahora.getTime();
  const dura = (horario.fin - horario.inicio + DIA) % DIA || DIA;
  const van = (minutoDelDia(ms) - horario.inicio + DIA) % DIA;
  const columnas = Math.min(12, Math.max(1, Math.round(dura / 60)));
  const horas = (cumplido: number) => Array.from({ length: columnas }, (_, i) => Math.min(1, Math.max(0, cumplido * columnas - i)));

  const empezo = turno.fechaInicio ? Date.parse(turno.fechaInicio) : Number.NaN;
  // Última vez que terminó este horario; si el turno ya estaba abierto, terminó con él.
  const ultimoFin = ms - ((minutoDelDia(ms) - horario.fin + DIA) % DIA) * MINUTO;
  if (Number.isFinite(empezo) && empezo < ultimoFin - MINUTO) {
    const fin = empezo + (((horario.fin - minutoDelDia(empezo) + DIA) % DIA) || DIA) * MINUTO;
    const [hoy, dia] = [fechaCorta(ahora), fechaCorta(fin)];
    const hora = horarioVisible(turno.horarioAsignado).split(' – ')[1];
    return { estado: 'vencido', titular: hoy === dia ? `Terminó a las ${hora}` : `Terminó el ${fechaBreve(dia, ahora)}`, horas: horas(1) };
  }
  if (van >= dura) return { estado: 'activo', titular: `Empieza a las ${horarioVisible(turno.horarioAsignado).split(' – ')[0]}`, horas: horas(0) };
  return { estado: 'activo', titular: duracion(dura - van), horas: horas(van / dura) };
}

// ── Viaje ──

export interface ViajeOperador {
  codigo: string;
  estado: string;
  buqueId?: string | { nombre?: string } | null;
  origenId?: string | { ciudad?: string; pais?: string; nombre?: string } | null;
  destinoId?: string | { ciudad?: string; pais?: string; nombre?: string } | null;
  fechas?: { llegadaEstimada?: string | null };
  velocidadNudos?: number;
  resumenCarga?: { contenedores?: number; toneladas?: number };
}

const ESTADOS: Record<string, MobileShipment['status']> = {
  programado: 'PROGRAMADO',
  en_ruta: 'EN RUTA',
  retrasado: 'RETRASADO',
  en_aduana: 'EN ADUANA',
  finalizado: 'ENTREGADO',
};

/** Estado del viaje con las palabras de la app; `null` si es otro (por ejemplo, cancelado). */
export const estadoDeViaje = (estado = ''): MobileShipment['status'] | null => ESTADOS[estado.toLowerCase()] ?? null;

/** «Shanghái – Guayaquil»; vacío si falta un puerto. */
export function rutaDeViaje(viaje: Pick<ViajeOperador, 'origenId' | 'destinoId'>): string {
  const nombres = [viaje.origenId, viaje.destinoId].map((p) => (p && typeof p === 'object' ? puerto(p.ciudad || p.nombre || '', p.pais).nombre : ''));
  return nombres.every(Boolean) ? nombres.join(' – ') : '';
}

export function llegadaDeViaje(viaje: Pick<ViajeOperador, 'estado' | 'fechas'>, ahora = new Date()): string {
  return fraseLlegada({ arrivalDate: fechaCorta(viaje.fechas?.llegadaEstimada), status: estadoDeViaje(viaje.estado) ?? 'PROGRAMADO' }, ahora);
}

/** Buque, o el código si aún no tiene uno. */
export function buqueDeViaje(viaje: ViajeOperador): string {
  return sinDemo((typeof viaje.buqueId === 'object' && viaje.buqueId?.nombre) || '');
}

/** Datos del viaje; el que falta no aparece. */
export function datosDeViaje(viaje: ViajeOperador): Array<{ nombre: string; valor: string }> {
  const { contenedores = 0, toneladas = 0 } = viaje.resumenCarga ?? {};
  const nudos = viaje.velocidadNudos ?? 0;
  return [
    { nombre: 'Contenedores', valor: contenedores > 0 ? miles(contenedores) : '' },
    { nombre: 'Carga', valor: toneladas > 0 ? `${miles(toneladas)} t` : '' },
    { nombre: 'Velocidad', valor: nudos > 0 ? `${miles(nudos)} ${nudos === 1 ? 'nudo' : 'nudos'}` : '' },
  ].filter(({ valor }) => valor);
}

// ── Métricas ──

export interface Barra {
  clave: string;
  /** Bajo la barra: «vie», «Hoy» u «8:00». */
  nombre: string;
  /** En el título de la lista: «vie 19 dic» o «de 8:00 a 9:59». */
  detalle: string;
  desde: number;
  hasta: number;
  actual: boolean;
  total: number;
  /** Altura respecto a la barra más alta, en %; con algo que contar, nunca menos de 5 para que se vea. */
  alto: number;
}

const COLUMNAS = 7;

function medir(barras: Array<Omit<Barra, 'total' | 'alto'>>, fechas: readonly number[]): Barra[] {
  const totales = barras.map(({ desde, hasta }) => fechas.filter((f) => f >= desde && f < hasta).length);
  const mayor = Math.max(1, ...totales);
  return barras.map((barra, i) => ({ ...barra, total: totales[i], alto: totales[i] && Math.max(5, (totales[i] / mayor) * 100) }));
}

/** Siete días de calendario, del más antiguo a hoy. */
export function barrasPorDia(fechas: readonly number[], ahora = new Date()): Barra[] {
  const diaMas = (n: number) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + n);
  return medir(Array.from({ length: COLUMNAS }, (_, i) => {
    const fecha = diaMas(i - COLUMNAS + 1);
    const semana = fecha.toLocaleDateString('es-EC', { weekday: 'short' }).replace('.', '');
    const actual = i === COLUMNAS - 1;
    return {
      clave: fecha.toDateString(),
      nombre: actual ? 'Hoy' : semana,
      detalle: `${semana} ${fecha.toLocaleDateString('es-EC', { day: 'numeric', month: 'short' }).replace('.', '')}`,
      desde: fecha.getTime(),
      hasta: diaMas(i - COLUMNAS + 2).getTime(),
      actual,
    };
  }), fechas);
}

/** Las horas de hoy en siete barras que acaban en la hora actual; si la jornada es más larga, cada una junta varias horas. */
export function barrasPorHora(fechas: readonly number[], ahora = new Date()): Barra[] {
  const hora = ahora.getHours();
  const primera = Math.min(hora, ...fechas.map((f) => new Date(f).getHours()));
  const paso = Math.ceil((hora - primera + 1) / COLUMNAS);
  const inicio = Math.max(0, hora + 1 - COLUMNAS * paso);
  const enHora = (h: number) => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), h).getTime();
  return medir(Array.from({ length: COLUMNAS }, (_, i) => {
    const desde = inicio + i * paso;
    return {
      clave: `h${desde}`,
      nombre: `${desde}:00`,
      detalle: `de ${desde}:00 a ${desde + paso - 1}:59`,
      desde: enHora(desde),
      hasta: enHora(desde + paso),
      actual: hora >= desde && hora < desde + paso,
    };
  }), fechas);
}

/** Porcentaje sin decimales; solo dice 100 % cuando todos fueron correctos. */
export const porcentaje = (parte: number): number => (parte >= 1 ? 100 : Math.min(99, Math.round(parte * 100)));
