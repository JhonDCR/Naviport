import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { KpisService } from './kpis.service';
import { Buque, Incidente, Viaje } from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { WebAlertsService } from '../web-operations/web-operations.module';
import { reportRange } from './kpis-report-range';
import { RolUsuario } from '../../common/enums/rol.enum';

describe('KpisService', () => {
  let service: KpisService;
  const mockRedisService = {
    obtenerKpiResumen: jest.fn(),
    guardarKpiResumen: jest.fn(),
    obtenerKpiReportes: jest.fn(),
    guardarKpiReportes: jest.fn(),
    obtenerAlertasActivas: jest.fn(),
    eliminarAlerta: jest.fn(),
    invalidarKpiResumen: jest.fn(),
  };

  const mockWebAlertsService = {
    marcarResueltaPorReferencia: jest.fn().mockResolvedValue(undefined),
  };

  const createViajeFindChain = (docs: unknown[]) => ({
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(docs),
    }),
  });

  const createIncidenteFindChain = (docs: unknown[]) => ({
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(docs),
    }),
  });

  const defaultFacetExec = () => {
    const now = new Date(Date.now() - 5 * 3_600_000);
    return Promise.resolve([
      {
        resumen: [
          {
            _id: null,
            totalViajes: 10,
            viajesPuntuales: 9,
            toneladasMes: 15000,
            viajesEnRuta: 6,
            viajesProgramados: 1,
            viajesFinalizados: 2,
            viajesRetrasados: 1,
          },
        ],
        serieMensual: [
          {
            _id: { anio: now.getUTCFullYear(), mes: now.getUTCMonth() + 1 },
            toneladas: 15000,
          },
        ],
      },
    ]);
  };

  const mockViajeModel = {
    aggregate: jest.fn().mockReturnValue({
      exec: jest.fn().mockImplementation(defaultFacetExec),
    }),
    find: jest.fn().mockImplementation(() =>
      createViajeFindChain([
        {
          codigo: '#BU-1234XYZ',
          estado: 'en_ruta',
          fechas: { salida: new Date(), llegadaEstimada: new Date() },
          buqueId: { nombre: 'Maersk Horizon' },
          origenId: { ciudad: 'Shanghai' },
          destinoId: { ciudad: 'Guayaquil' },
          resumenCarga: { contenedores: 120, toneladas: 2400 },
          finanzas: { ingresosEstimadosUSD: 420000, costoOperativoUSD: 255000 },
        },
      ]),
    ),
    findOne: jest.fn(),
    findById: jest.fn(),
    updateOne: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    }),
  };

  const mockBuqueModel = {
    countDocuments: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(5),
    }),
  };

  const mockIncidenteModel = {
    countDocuments: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(1),
    }),
    find: jest.fn().mockImplementation(() => createIncidenteFindChain([])),
    updateMany: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockViajeModel.aggregate.mockReturnValue({
      exec: jest.fn().mockImplementation(defaultFacetExec),
    });
    mockViajeModel.find.mockImplementation(() =>
      createViajeFindChain([
        {
          codigo: '#BU-1234XYZ',
          estado: 'en_ruta',
          fechas: { salida: new Date(), llegadaEstimada: new Date() },
          buqueId: { nombre: 'Maersk Horizon' },
          origenId: { ciudad: 'Shanghai' },
          destinoId: { ciudad: 'Guayaquil' },
          resumenCarga: { contenedores: 120, toneladas: 2400 },
          finanzas: { ingresosEstimadosUSD: 420000, costoOperativoUSD: 255000 },
        },
      ]),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        KpisService,
        { provide: getModelToken(Viaje.name), useValue: mockViajeModel },
        { provide: getModelToken(Buque.name), useValue: mockBuqueModel },
        { provide: getModelToken(Incidente.name), useValue: mockIncidenteModel },
        { provide: RedisService, useValue: mockRedisService },
        { provide: WebAlertsService, useValue: mockWebAlertsService },
      ],
    }).compile();

    service = module.get<KpisService>(KpisService);
  });

  it('should return cached KPIs when present in Redis (kpi:resumen)', async () => {
    mockRedisService.obtenerKpiResumen.mockResolvedValueOnce({
      puntualidad: 94,
      toneladasMes: 14500,
      buquesActivos: 8,
      totalBuques: 10,
      porcentajeFlotaOperativa: 80,
      viajesEnRuta: 12,
      incidentesPendientes: 2,
      toneladasPorMes: [],
      distribucionEstadoViajes: {
        en_ruta: 5,
        programado: 2,
        finalizado: 2,
        retrasado: 1,
      },
      enviosYAlertasRecientes: [],
    });

    const res = await service.obtenerResumen();
    expect(res.origenCache).toBe(true);
    expect(res.puntualidad).toBe(94);
    expect(mockViajeModel.aggregate).not.toHaveBeenCalled();
  });

  it('should aggregate via single $facet without redundant viajeModel.find() and store in Redis when cache misses', async () => {
    mockRedisService.obtenerKpiResumen.mockResolvedValueOnce(null);

    const res = await service.obtenerResumen();
    expect(res.origenCache).toBe(false);
    expect(res.puntualidad).toBe(90);
    expect(res.toneladasMes).toBe(15000);
    expect(res.toneladasPorMes.length).toBe(6);
    expect(res.toneladasPorMes[5].toneladas).toBe(15000);
    expect(res.distribucionEstadoViajes.en_ruta).toBe(6);
    // Only 1 find() call for obtenerEnviosYAlertasRecientes (no redundant full-collection scan)
    expect(mockViajeModel.find).toHaveBeenCalledTimes(1);
    expect(mockViajeModel.aggregate).toHaveBeenCalledTimes(1);
    expect(mockRedisService.guardarKpiResumen).toHaveBeenCalledWith(
      expect.objectContaining({ puntualidad: 90, toneladasMes: 15000 }),
      300,
    );
  });

  it('should return punctualidad = 0 (not NaN, 94, or 100) on empty database in resumen and reportes', async () => {
    mockRedisService.obtenerKpiResumen.mockResolvedValueOnce(null);
    mockRedisService.obtenerKpiReportes.mockResolvedValueOnce(null);
    mockViajeModel.aggregate.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue([{ resumen: [], serieMensual: [] }]),
    });
    mockViajeModel.find.mockImplementation(() => createViajeFindChain([]));

    const resumen = await service.obtenerResumen();
    expect(resumen.puntualidad).toBe(0);
    expect(resumen.toneladasMes).toBe(0);

    const reporte = await service.obtenerReportes('mes');
    expect(reporte.puntualidad).toBe(0);
    expect(reporte.margenOperativoUSD).toBe(0);
    expect(reporte.evolucionIngresos.every((m) => m.puntualidad === 0)).toBe(
      true,
    );
  });

  it('should generate and cache managerial reports with a single viajeModel.find() call for period data', async () => {
    mockRedisService.obtenerKpiReportes.mockResolvedValueOnce(null);

    const reporte = await service.obtenerReportes('mes');
    expect(reporte.origenCache).toBe(false);
    expect(reporte.periodo).toBe('mes');
    expect(reporte.ingresosUSD).toBe(420000);
    expect(reporte.costoOperativoUSD).toBe(255000);
    expect(reporte.margenOperativoUSD).toBe(165000);
    // 1 find() for report voyages + 1 find() for enviosYAlertasRecientes (no redundant second full scan)
    expect(mockViajeModel.find).toHaveBeenCalledTimes(2);
    expect(mockRedisService.guardarKpiReportes).toHaveBeenCalledWith(
      'mes',
      expect.objectContaining({ ingresosUSD: 420000 }),
      300,
    );
  });

  it('should compute unified real margenOperativoUSD (including negative margins) consistently across period, range, and CSV', async () => {
    mockRedisService.obtenerKpiReportes.mockResolvedValueOnce(null);
    const salida = new Date('2026-11-15T12:00:00.000Z');
    const lossVoyage = {
      codigo: 'V-LOSS-01',
      estado: 'finalizado',
      fechas: { salida, llegadaEstimada: salida, llegadaReal: salida },
      buqueId: { nombre: 'Pacific Star II' },
      origenId: { ciudad: 'Miami' },
      destinoId: { ciudad: 'Guayaquil' },
      resumenCarga: { contenedores: 20, toneladas: 400 },
      finanzas: { ingresosEstimadosUSD: 100000, costoOperativoUSD: 125000 },
    };

    mockViajeModel.find.mockImplementation(() =>
      createViajeFindChain([
        {
          ...lossVoyage,
          fechas: { salida: new Date(), llegadaEstimada: new Date() },
        },
      ]),
    );
    const reportePeriodo = await service.obtenerReportes('mes');
    expect(reportePeriodo.margenOperativoUSD).toBe(-25000);
    expect(reportePeriodo.margenPorcentaje).toBe(-25);

    mockViajeModel.find.mockImplementation(() =>
      createViajeFindChain([lossVoyage]),
    );
    const range = reportRange('2026-11-01', '2026-11-30');
    const reporteRango = await service.obtenerReportes(undefined, range);
    expect(reporteRango.margenOperativoUSD).toBe(-25000);
    expect(reporteRango.margenPorcentaje).toBe(-25);

    const csv = await service.exportarReportesCsv(undefined, range);
    expect(csv.csvContent).toContain('"-25000"');
  });

  it('should parse Redis Set alertas:activas into structured alerts without duplicates', async () => {
    mockRedisService.obtenerAlertasActivas.mockResolvedValueOnce([
      'viaje_retrasado:V-2026-014',
      'viaje_retrasado:V-2026-014',
      'mantenimiento_vencido:IMO-9876543',
      '  ',
    ]);

    const alertas = await service.obtenerAlertasActivas();
    expect(alertas).toEqual([
      {
        id: 'viaje_retrasado:V-2026-014',
        tipo: 'viaje_retrasado',
        referencia: 'V-2026-014',
      },
      {
        id: 'mantenimiento_vencido:IMO-9876543',
        tipo: 'mantenimiento_vencido',
        referencia: 'IMO-9876543',
      },
    ]);
  });

  it('should synchronize Redis, incidents, voyage state and web-operations when resolving an active alert', async () => {
    const viajeId = new Types.ObjectId();
    const userId = new Types.ObjectId().toHexString();
    mockViajeModel.findOne.mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: viajeId,
          codigo: 'V-2026-014',
          estado: 'retrasado',
        }),
      }),
    });

    const result = await service.resolverAlertaActiva(
      'viaje_retrasado:V-2026-014',
      {
        sub: userId,
        correo: 'gerente@naviport.com',
        rol: RolUsuario.GERENTE,
        nombre: 'Elena Vásquez',
      },
    );

    expect(result).toEqual({
      id: 'viaje_retrasado:V-2026-014',
      resuelta: true,
    });
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
    );
    expect(mockIncidenteModel.updateMany).toHaveBeenCalled();
    expect(mockViajeModel.updateOne).toHaveBeenCalledWith(
      { _id: viajeId, estado: 'retrasado' },
      { $set: { estado: 'en_ruta' } },
    );
    expect(mockWebAlertsService.marcarResueltaPorReferencia).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
      'Elena Vásquez',
    );
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should mark finalized voyages with llegadaReal > llegadaEstimada as not punctual in reports and monthly series', async () => {
    mockRedisService.obtenerKpiReportes.mockResolvedValueOnce(null);
    const now = new Date();
    const estimada = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const llegadaTarde = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000);
    const llegadaATiempo = new Date(estimada.getTime() - 1 * 60 * 60 * 1000);

    mockViajeModel.find.mockImplementation(() =>
      createViajeFindChain([
        {
          codigo: 'V-ATRASADO-REAL',
          estado: 'finalizado',
          fechas: { salida: now, llegadaEstimada: estimada, llegadaReal: llegadaTarde },
          buqueId: { nombre: 'Maersk Horizon' },
          origenId: { ciudad: 'Shanghai' },
          destinoId: { ciudad: 'Guayaquil' },
          resumenCarga: { contenedores: 50, toneladas: 1000 },
          finanzas: { ingresosEstimadosUSD: 100000, costoOperativoUSD: 50000 },
        },
        {
          codigo: 'V-PUNTUAL',
          estado: 'finalizado',
          fechas: { salida: now, llegadaEstimada: estimada, llegadaReal: llegadaATiempo },
          buqueId: { nombre: 'MSC Irina' },
          origenId: { ciudad: 'Miami' },
          destinoId: { ciudad: 'Guayaquil' },
          resumenCarga: { contenedores: 50, toneladas: 1000 },
          finanzas: { ingresosEstimadosUSD: 100000, costoOperativoUSD: 50000 },
        },
      ]),
    );

    const reporte = await service.obtenerReportes('mes');
    expect(reporte.puntualidad).toBe(50);
    const currentMonthPoint =
      reporte.evolucionIngresos[reporte.evolucionIngresos.length - 1];
    expect(currentMonthPoint.puntualidad).toBe(50);
  });
});
