import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model, Types } from 'mongoose';
import {
  Buque,
  BuqueDocument,
  Incidente,
  IncidenteDocument,
  Viaje,
  ViajeDocument,
} from '../../database/schemas';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { RedisService } from '../../redis/redis.service';
import { WebAlertsService } from '../web-operations/web-operations.module';
import { ecuadorOffsetMs, type ReportRange } from './kpis-report-range';

export type PeriodoReporte = 'mes' | 'trimestre' | 'anio';

export interface ToneladasMesItem {
  mes: string;
  anio: number;
  toneladas: number;
}

export interface KpiResumenData {
  puntualidad: number;
  toneladasMes: number;
  buquesActivos: number;
  totalBuques: number;
  porcentajeFlotaOperativa: number;
  viajesEnRuta: number;
  incidentesPendientes: number;
  toneladasPorMes: ToneladasMesItem[];
  distribucionEstadoViajes: {
    en_ruta: number;
    programado: number;
    finalizado: number;
    retrasado: number;
  };
  enviosYAlertasRecientes: Array<Record<string, unknown>>;
  origenCache: boolean;
}

export interface AlertaActivaItem {
  id: string;
  tipo: string;
  referencia: string;
}

export interface ReporteGerencialData {
  periodo: PeriodoReporte | 'rango';
  desde?: string;
  hasta?: string;
  ingresosUSD: number;
  costoOperativoUSD: number;
  margenOperativoUSD: number;
  margenPorcentaje: number;
  viajesCompletados: number;
  puntualidad: number;
  evolucionIngresos: Array<{
    mes: string;
    anio: number;
    ingresosUSD: number;
    costoOperativoUSD: number;
    puntualidad: number;
  }>;
  cargaPorRuta: Array<{
    ruta: string;
    toneladas: number;
    viajes: number;
  }>;
  enviosYAlertasRecientes: Array<Record<string, unknown>>;
  origenCache: boolean;
}

interface ViajeAggResult {
  _id: null;
  totalViajes: number;
  viajesPuntuales: number;
  toneladasMes: number;
  viajesEnRuta: number;
  viajesProgramados: number;
  viajesFinalizados: number;
  viajesRetrasados: number;
}

interface ViajeSerieMensualAgg {
  _id: {
    anio: number;
    mes: number;
  };
  toneladas: number;
}

interface ViajeFacetResult {
  resumen: ViajeAggResult[];
  serieMensual: ViajeSerieMensualAgg[];
}

interface PopulatedViajeReporte {
  _id: unknown;
  codigo: string;
  estado: string;
  fechas: { salida: Date; llegadaEstimada: Date; llegadaReal?: Date };
  buqueId?: { nombre?: string; imo?: string };
  origenId?: { ciudad?: string; pais?: string };
  destinoId?: { ciudad?: string; pais?: string };
  resumenCarga?: { contenedores?: number; toneladas?: number };
  finanzas?: { ingresosEstimadosUSD?: number; costoOperativoUSD?: number };
}

const MESES_CORTOS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

@Injectable()
export class KpisService {
  constructor(
    @InjectModel(Viaje.name)
    private readonly viajeModel: Model<ViajeDocument>,
    @InjectModel(Buque.name)
    private readonly buqueModel: Model<BuqueDocument>,
    @InjectModel(Incidente.name)
    private readonly incidenteModel: Model<IncidenteDocument>,
    private readonly redisService: RedisService,
    @Optional() private readonly webAlertsService?: WebAlertsService,
  ) {}

  /**
   * Puntualidad consistente: retorna 0 cuando no existen viajes (evita NaN o 100% engañoso en BD vacía).
   */
  private calcularPorcentajePuntualidad(
    puntuales: number,
    total: number,
  ): number {
    if (!Number.isFinite(total) || total <= 0) {
      return 0;
    }
    const safePuntuales = Number.isFinite(puntuales) ? Math.max(0, puntuales) : 0;
    return Math.min(100, Math.round((safePuntuales / total) * 100));
  }

  /**
   * Cálculo unificado de margen operativo (sin recortar pérdidas) para reportes, rangos y exportación CSV.
   */
  private calcularMargenOperativo(
    ingresosUSD: number,
    costoOperativoUSD: number,
  ): { margenOperativoUSD: number; margenPorcentaje: number } {
    const ingresos = Number.isFinite(ingresosUSD) ? ingresosUSD : 0;
    const costos = Number.isFinite(costoOperativoUSD) ? costoOperativoUSD : 0;
    const margenOperativoUSD = Number((ingresos - costos).toFixed(2));
    const margenPorcentaje =
      ingresos > 0 ? Math.round((margenOperativoUSD / ingresos) * 100) : 0;
    return { margenOperativoUSD, margenPorcentaje };
  }

  private normalizarPeriodo(periodo?: string): PeriodoReporte {
    if (periodo === 'trimestre' || periodo === 'anio') {
      return periodo;
    }
    return 'mes';
  }

  private obtenerFechaCorte(periodo: PeriodoReporte): Date {
    const ahora = new Date();
    const dias =
      periodo === 'mes' ? 30 : periodo === 'trimestre' ? 90 : 365;
    return new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
  }

  private async obtenerEnviosYAlertasRecientes(): Promise<
    Array<Record<string, unknown>>
  > {
    const [viajesRecientes, incidentesAbiertos] = await Promise.all([
      this.viajeModel
        .find()
        .populate('buqueId')
        .populate('origenId')
        .populate('destinoId')
        .sort({ 'fechas.salida': -1 })
        .limit(5)
        .lean()
        .exec(),
      this.incidenteModel
        .find({ estado: { $ne: 'resuelto' } })
        .populate('viajeId')
        .populate('buqueId')
        .sort({ fecha: -1 })
        .limit(5)
        .lean()
        .exec(),
    ]);

    const eventosViajes = (
      viajesRecientes as unknown as PopulatedViajeReporte[]
    ).map((v) => ({
      tipoRegistro: 'viaje',
      referencia: v.codigo,
      buque: v.buqueId?.nombre ?? 'N/A',
      ruta: `${v.origenId?.ciudad ?? 'Origen'} → ${v.destinoId?.ciudad ?? 'Destino'}`,
      estado: v.estado,
      toneladas: v.resumenCarga?.toneladas ?? 0,
      fecha: v.fechas?.salida ?? new Date(),
    }));

    const eventosIncidentes = incidentesAbiertos.map((inc) => {
      const viajePop = inc.viajeId as unknown as { codigo?: string } | null;
      const buquePop = inc.buqueId as unknown as { nombre?: string } | null;
      return {
        tipoRegistro: 'alerta_incidente',
        id: String(inc._id),
        referencia: viajePop?.codigo ?? String(inc.viajeId),
        buque: buquePop?.nombre ?? 'N/A',
        ruta: inc.descripcion,
        estado: inc.estado ?? 'abierto',
        gravedad: inc.gravedad,
        fecha: inc.fecha,
      };
    });

    return [...eventosIncidentes, ...eventosViajes].slice(0, 8);
  }

  private esViajePuntual(v: PopulatedViajeReporte): boolean {
    if (v.estado === 'retrasado') {
      return false;
    }
    if (v.fechas?.llegadaReal && v.fechas?.llegadaEstimada) {
      const actual = new Date(v.fechas.llegadaReal).getTime();
      const estimada = new Date(v.fechas.llegadaEstimada).getTime();
      if (Number.isFinite(actual) && Number.isFinite(estimada)) {
        return actual <= estimada;
      }
    }
    return true;
  }

  private construirSerieMensual(
    viajes: PopulatedViajeReporte[],
    cantidadMeses = 6,
    filtrarRango = false,
  ) {
    const ahora = new Date();
    const mapa = new Map<
      string,
      {
        mes: string;
        anio: number;
        toneladas: number;
        ingresosUSD: number;
        costoOperativoUSD: number;
        total: number;
        puntuales: number;
      }
    >();

    for (let i = filtrarRango ? -1 : cantidadMeses - 1; i >= 0; i -= 1) {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      mapa.set(key, {
        mes: MESES_CORTOS[d.getMonth()],
        anio: d.getFullYear(),
        toneladas: 0,
        ingresosUSD: 0,
        costoOperativoUSD: 0,
        total: 0,
        puntuales: 0,
      });
    }

    for (const v of viajes) {
      if (!v.fechas?.salida) continue;
      const d = new Date(v.fechas.salida);
      const local = filtrarRango ? new Date(d.getTime() - ecuadorOffsetMs) : d;
      const year = filtrarRango ? local.getUTCFullYear() : local.getFullYear();
      const month = filtrarRango ? local.getUTCMonth() : local.getMonth();
      const key = `${year}-${month}`;
      let bucket = mapa.get(key);
      if (filtrarRango && !bucket) {
        bucket = { mes: MESES_CORTOS[month], anio: year, toneladas: 0, ingresosUSD: 0, costoOperativoUSD: 0, total: 0, puntuales: 0 };
        mapa.set(key, bucket);
      }
      if (bucket) {
        bucket.toneladas += v.resumenCarga?.toneladas ?? 0;
        bucket.ingresosUSD += v.finanzas?.ingresosEstimadosUSD ?? 0;
        bucket.costoOperativoUSD += v.finanzas?.costoOperativoUSD ?? 0;
        bucket.total += 1;
        if (this.esViajePuntual(v)) {
          bucket.puntuales += 1;
        }
      }
    }

    const rows = Array.from(mapa.values());
    return filtrarRango ? rows.sort((a, b) => a.anio - b.anio || MESES_CORTOS.indexOf(a.mes) - MESES_CORTOS.indexOf(b.mes)) : rows;
  }

  async obtenerResumen(): Promise<KpiResumenData> {
    const cached = await this.redisService.obtenerKpiResumen<
      Omit<KpiResumenData, 'origenCache'>
    >();

    if (cached) {
      return {
        ...cached,
        origenCache: true,
      };
    }

    const ahora = new Date();
    const inicioMesActual = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const inicioMesSiguiente = new Date(
      ahora.getFullYear(),
      ahora.getMonth() + 1,
      1,
    );
    const inicioSerie6Meses = new Date(
      ahora.getFullYear(),
      ahora.getMonth() - 5,
      1,
    );

    const [
      viajesFacet,
      buquesActivos,
      totalBuques,
      incidentesPendientes,
      enviosYAlertasRecientes,
    ] = await Promise.all([
      this.viajeModel
        .aggregate<ViajeFacetResult>([
          {
            $facet: {
              resumen: [
                {
                  $group: {
                    _id: null,
                    totalViajes: { $sum: 1 },
                    viajesPuntuales: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $ne: ['$estado', 'retrasado'] },
                              {
                                $or: [
                                  {
                                    $eq: [
                                      { $ifNull: ['$fechas.llegadaReal', null] },
                                      null,
                                    ],
                                  },
                                  {
                                    $eq: [
                                      {
                                        $ifNull: [
                                          '$fechas.llegadaEstimada',
                                          null,
                                        ],
                                      },
                                      null,
                                    ],
                                  },
                                  {
                                    $lte: [
                                      '$fechas.llegadaReal',
                                      '$fechas.llegadaEstimada',
                                    ],
                                  },
                                ],
                              },
                            ],
                          },
                          1,
                          0,
                        ],
                      },
                    },
                    toneladasMes: {
                      $sum: {
                        $cond: [
                          {
                            $and: [
                              { $gte: ['$fechas.salida', inicioMesActual] },
                              { $lt: ['$fechas.salida', inicioMesSiguiente] },
                            ],
                          },
                          { $ifNull: ['$resumenCarga.toneladas', 0] },
                          0,
                        ],
                      },
                    },
                    viajesEnRuta: {
                      $sum: {
                        $cond: [{ $eq: ['$estado', 'en_ruta'] }, 1, 0],
                      },
                    },
                    viajesProgramados: {
                      $sum: {
                        $cond: [{ $eq: ['$estado', 'programado'] }, 1, 0],
                      },
                    },
                    viajesFinalizados: {
                      $sum: {
                        $cond: [{ $eq: ['$estado', 'finalizado'] }, 1, 0],
                      },
                    },
                    viajesRetrasados: {
                      $sum: {
                        $cond: [{ $eq: ['$estado', 'retrasado'] }, 1, 0],
                      },
                    },
                  },
                },
              ],
              serieMensual: [
                {
                  $match: {
                    'fechas.salida': {
                      $gte: inicioSerie6Meses,
                      $lt: inicioMesSiguiente,
                    },
                  },
                },
                {
                  $group: {
                    _id: {
                      anio: { $year: '$fechas.salida' },
                      mes: { $month: '$fechas.salida' },
                    },
                    toneladas: {
                      $sum: { $ifNull: ['$resumenCarga.toneladas', 0] },
                    },
                  },
                },
              ],
            },
          },
        ])
        .exec(),
      this.buqueModel.countDocuments({ estado: 'activo' }).exec(),
      this.buqueModel.countDocuments().exec(),
      this.incidenteModel
        .countDocuments({ estado: { $ne: 'resuelto' } })
        .exec(),
      this.obtenerEnviosYAlertasRecientes(),
    ]);

    const facetRow = viajesFacet[0];
    const stats = facetRow?.resumen?.[0];
    const totalViajes = stats?.totalViajes ?? 0;
    const puntualidad = this.calcularPorcentajePuntualidad(
      stats?.viajesPuntuales ?? 0,
      totalViajes,
    );

    const serieMap = new Map<string, number>();
    for (const item of facetRow?.serieMensual ?? []) {
      const anio = item?._id?.anio;
      const mes = item?._id?.mes;
      if (typeof anio === 'number' && typeof mes === 'number') {
        serieMap.set(`${anio}-${mes - 1}`, item.toneladas ?? 0);
      }
    }

    const toneladasPorMes: ToneladasMesItem[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      toneladasPorMes.push({
        mes: MESES_CORTOS[d.getMonth()],
        anio: d.getFullYear(),
        toneladas: serieMap.get(key) ?? 0,
      });
    }

    const payloadSinOrigen: Omit<KpiResumenData, 'origenCache'> = {
      puntualidad,
      toneladasMes: stats?.toneladasMes ?? 0,
      buquesActivos,
      totalBuques,
      porcentajeFlotaOperativa:
        totalBuques > 0 ? Math.round((buquesActivos / totalBuques) * 100) : 0,
      viajesEnRuta: stats?.viajesEnRuta ?? 0,
      incidentesPendientes,
      toneladasPorMes,
      distribucionEstadoViajes: {
        en_ruta: stats?.viajesEnRuta ?? 0,
        programado: stats?.viajesProgramados ?? 0,
        finalizado: stats?.viajesFinalizados ?? 0,
        retrasado: stats?.viajesRetrasados ?? 0,
      },
      enviosYAlertasRecientes,
    };

    await this.redisService.guardarKpiResumen(payloadSinOrigen, 300);

    return {
      ...payloadSinOrigen,
      origenCache: false,
    };
  }

  async obtenerReportes(periodoRaw?: string, range?: ReportRange): Promise<ReporteGerencialData> {
    const periodo = this.normalizarPeriodo(periodoRaw);
    const cached = range ? null : await this.redisService.obtenerKpiReportes<
      Omit<ReporteGerencialData, 'origenCache'>
    >(periodo);

    if (cached) {
      return {
        ...cached,
        origenCache: true,
      };
    }

    const ahora = new Date();
    const fechaCorte = range ? range.start : this.obtenerFechaCorte(periodo);
    const inicioSerie6Meses = new Date(
      ahora.getFullYear(),
      ahora.getMonth() - 5,
      1,
    );
    const salidas = range
      ? { $gte: range.start, $lt: range.endExclusive }
      : {
          $gte:
            fechaCorte.getTime() < inicioSerie6Meses.getTime()
              ? fechaCorte
              : inicioSerie6Meses,
        };

    const [viajesConsultados, enviosYAlertasRecientes] = await Promise.all([
      this.viajeModel
        .find({ 'fechas.salida': salidas })
        .populate('buqueId')
        .populate('origenId')
        .populate('destinoId')
        .lean()
        .exec(),
      range ? [] : this.obtenerEnviosYAlertasRecientes(),
    ]);

    const viajesTodosPop =
      viajesConsultados as unknown as PopulatedViajeReporte[];
    const viajesPop = range
      ? viajesTodosPop
      : viajesTodosPop.filter((v) => {
          if (!v.fechas?.salida) return false;
          return new Date(v.fechas.salida).getTime() >= fechaCorte.getTime();
        });

    let ingresosUSD = 0;
    let costoOperativoUSD = 0;
    let viajesCompletados = 0;
    let viajesPuntuales = 0;
    const rutasMap = new Map<
      string,
      { ruta: string; toneladas: number; viajes: number }
    >();

    for (const v of viajesPop) {
      ingresosUSD += v.finanzas?.ingresosEstimadosUSD ?? 0;
      costoOperativoUSD += v.finanzas?.costoOperativoUSD ?? 0;
      if (v.estado === 'finalizado') {
        viajesCompletados += 1;
      }
      if (this.esViajePuntual(v)) {
        viajesPuntuales += 1;
      }

      const rutaNombre = `${v.origenId?.ciudad ?? 'Origen'} → ${v.destinoId?.ciudad ?? 'Destino'}`;
      const current = rutasMap.get(rutaNombre) ?? {
        ruta: rutaNombre,
        toneladas: 0,
        viajes: 0,
      };
      current.toneladas += v.resumenCarga?.toneladas ?? 0;
      current.viajes += 1;
      rutasMap.set(rutaNombre, current);
    }

    const { margenOperativoUSD, margenPorcentaje } =
      this.calcularMargenOperativo(ingresosUSD, costoOperativoUSD);
    const puntualidad = this.calcularPorcentajePuntualidad(
      viajesPuntuales,
      viajesPop.length,
    );

    const serieMensual = this.construirSerieMensual(
      range ? viajesPop : viajesTodosPop,
      6,
      !!range,
    );

    const payload: Omit<ReporteGerencialData, 'origenCache'> = {
      ...(range ? { periodo: 'rango' as const, desde: range.desde, hasta: range.hasta } : { periodo }),
      ingresosUSD,
      costoOperativoUSD,
      margenOperativoUSD,
      margenPorcentaje,
      viajesCompletados,
      puntualidad,
      evolucionIngresos: serieMensual.map((item) => ({
        mes: item.mes,
        anio: item.anio,
        ingresosUSD: item.ingresosUSD,
        costoOperativoUSD: item.costoOperativoUSD,
        puntualidad: this.calcularPorcentajePuntualidad(
          item.puntuales,
          item.total,
        ),
      })),
      cargaPorRuta: Array.from(rutasMap.values()).sort(
        (a, b) => b.toneladas - a.toneladas,
      ),
      enviosYAlertasRecientes,
    };

    if (!range) await this.redisService.guardarKpiReportes(periodo, payload, 300);

    return {
      ...payload,
      origenCache: false,
    };
  }

  async exportarReportesCsv(periodoRaw?: string, range?: ReportRange) {
    const periodo = this.normalizarPeriodo(periodoRaw);
    const salidas = range ? { $gte: range.start, $lt: range.endExclusive } : { $gte: this.obtenerFechaCorte(periodo) };

    const viajes = (await this.viajeModel
      .find({ 'fechas.salida': salidas })
      .populate('buqueId')
      .populate('origenId')
      .populate('destinoId')
      .sort({ 'fechas.salida': -1 })
      .lean()
      .exec()) as unknown as PopulatedViajeReporte[];

    const escapeCsv = (val: string | number): string => {
      const s = String(val).replace(/"/g, '""');
      return `"${s}"`;
    };

    const headers = [
      'Codigo',
      'Buque',
      'Origen',
      'Destino',
      'Estado',
      'Salida',
      'LlegadaEstimada',
      'Contenedores',
      'Toneladas',
      'IngresosUSD',
      'CostoOperativoUSD',
      'MargenUSD',
    ];

    const rows = viajes.map((v) => {
      const ingresos = v.finanzas?.ingresosEstimadosUSD ?? 0;
      const costos = v.finanzas?.costoOperativoUSD ?? 0;
      const { margenOperativoUSD } = this.calcularMargenOperativo(
        ingresos,
        costos,
      );
      return [
        escapeCsv(v.codigo),
        escapeCsv(v.buqueId?.nombre ?? 'N/A'),
        escapeCsv(v.origenId?.ciudad ?? 'N/A'),
        escapeCsv(v.destinoId?.ciudad ?? 'N/A'),
        escapeCsv(v.estado),
        escapeCsv(
          v.fechas?.salida ? new Date(v.fechas.salida).toISOString() : '',
        ),
        escapeCsv(
          v.fechas?.llegadaEstimada
            ? new Date(v.fechas.llegadaEstimada).toISOString()
            : '',
        ),
        escapeCsv(v.resumenCarga?.contenedores ?? 0),
        escapeCsv(v.resumenCarga?.toneladas ?? 0),
        escapeCsv(ingresos),
        escapeCsv(costos),
        escapeCsv(margenOperativoUSD),
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const dateStr = new Date().toISOString().slice(0, 10);

    return {
      filename: `naviport-reporte-${range ? range.desde + '-a-' + range.hasta : periodo + '-' + dateStr}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      totalRegistros: viajes.length,
      csvContent,
      generadoEn: new Date().toISOString(),
    };
  }

  private parsearAlertaId(rawId: string): AlertaActivaItem {
    const clean = rawId.trim();
    const sep = clean.indexOf(':');
    const tipo = sep > 0 ? clean.slice(0, sep) : 'alerta';
    const referencia =
      sep >= 0 && sep + 1 < clean.length ? clean.slice(sep + 1) : clean;
    return {
      id: clean,
      tipo,
      referencia,
    };
  }

  async obtenerAlertasActivas(): Promise<AlertaActivaItem[]> {
    const miembros = await this.redisService.obtenerAlertasActivas();
    const vistos = new Set<string>();
    const alertas: AlertaActivaItem[] = [];
    for (const miembro of miembros) {
      const clean = miembro?.trim();
      if (!clean || vistos.has(clean)) {
        continue;
      }
      vistos.add(clean);
      alertas.push(this.parsearAlertaId(clean));
    }
    return alertas;
  }

  private async buscarViajePorReferencia(referencia: string) {
    const byCodigo = await this.viajeModel
      .findOne({ codigo: referencia })
      .lean()
      .exec();
    if (byCodigo) {
      return byCodigo;
    }
    if (isValidObjectId(referencia)) {
      return this.viajeModel.findById(referencia).lean().exec();
    }
    return null;
  }

  async resolverAlertaActiva(
    alertaId: string,
    usuario?: JwtPayload,
  ): Promise<{
    id: string;
    resuelta: boolean;
  }> {
    const parsed = this.parsearAlertaId(alertaId);
    await this.redisService.eliminarAlerta(parsed.id);

    const resolucionSet: Record<string, unknown> = {
      estado: 'resuelto',
      fechaResolucion: new Date(),
    };
    if (usuario?.sub && isValidObjectId(usuario.sub)) {
      resolucionSet.resueltoPor = new Types.ObjectId(usuario.sub);
    }

    if (parsed.tipo === 'viaje_retrasado') {
      const viaje = await this.buscarViajePorReferencia(parsed.referencia);
      if (viaje) {
        await this.incidenteModel
          .updateMany(
            {
              viajeId: viaje._id,
              estado: { $ne: 'resuelto' },
              $or: [{ tipo: 'retraso' }, { gravedad: 'alta' }],
            },
            { $set: resolucionSet },
          )
          .exec();
        if (viaje.estado === 'retrasado') {
          await this.viajeModel
            .updateOne(
              { _id: viaje._id, estado: 'retrasado' },
              { $set: { estado: 'en_ruta' } },
            )
            .exec();
        }
      }
    } else if (parsed.tipo.startsWith('incidente_')) {
      const tipoIncidente = parsed.tipo.slice('incidente_'.length);
      const viaje = await this.buscarViajePorReferencia(parsed.referencia);
      if (viaje && tipoIncidente) {
        await this.incidenteModel
          .updateMany(
            {
              viajeId: viaje._id,
              tipo: tipoIncidente,
              estado: { $ne: 'resuelto' },
            },
            { $set: resolucionSet },
          )
          .exec();
      }
    } else if (parsed.tipo === 'averia_detectada') {
      await this.incidenteModel
        .updateMany(
          {
            codigoContenedor: parsed.referencia,
            tipo: 'averia',
            estado: { $ne: 'resuelto' },
          },
          { $set: resolucionSet },
        )
        .exec();
    }

    if (this.webAlertsService) {
      await this.webAlertsService.marcarResueltaPorReferencia(
        parsed.id,
        usuario?.nombre ?? 'Sistema',
      );
    }

    await this.redisService.invalidarKpiResumen();
    return {
      id: parsed.id,
      resuelta: true,
    };
  }
}

