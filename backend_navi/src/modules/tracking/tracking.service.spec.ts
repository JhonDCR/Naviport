import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { TrackingService } from './tracking.service';
import {
  Buque,
  Carga,
  Notificacion,
  Puerto,
  Usuario,
  Viaje,
} from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { RolUsuario } from '../../common/enums/rol.enum';

describe('TrackingService', () => {
  let service: TrackingService;

  const mockRedisService = {
    agregarAlerta: jest.fn(),
    eliminarAlerta: jest.fn(),
    invalidarKpiResumen: jest.fn(),
    obtenerNotificacionesLeidas: jest.fn().mockResolvedValue([]),
    marcarNotificacionLeida: jest.fn(),
    marcarTodasNotificacionesLeidas: jest.fn(),
  };

  const mockCargaModel = {
    find: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    countDocuments: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const mockViajeModel = {
    find: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const mockBuqueModel = {
    findById: jest.fn(),
  };

  const mockPuertoModel = {
    findById: jest.fn(),
  };

  const mockUsuarioModel = {
    findById: jest.fn(),
  };

  const mockNotificacionModel = {
    findOne: jest.fn(),
    updateOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn().mockResolvedValue({}),
    insertMany: jest.fn().mockResolvedValue([]),
    findByIdAndUpdate: jest.fn(),
    updateMany: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrackingService,
        { provide: getModelToken(Carga.name), useValue: mockCargaModel },
        { provide: getModelToken(Viaje.name), useValue: mockViajeModel },
        { provide: getModelToken(Buque.name), useValue: mockBuqueModel },
        { provide: getModelToken(Puerto.name), useValue: mockPuertoModel },
        { provide: getModelToken(Usuario.name), useValue: mockUsuarioModel },
        {
          provide: getModelToken(Notificacion.name),
          useValue: mockNotificacionModel,
        },
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<TrackingService>(TrackingService);
  });

  it('should enforce client isolation when requesting timeline of another client', async () => {
    const ownerId = new Types.ObjectId();
    const otherClientId = new Types.ObjectId();

    mockCargaModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(),
        clienteId: ownerId,
        codigoContenedor: '#CN-9823',
        historialEventos: [],
      }),
    });

    await expect(
      service.obtenerTimeline('#CN-9823', {
        sub: String(otherClientId),
        correo: 'otro@cliente.com',
        rol: RolUsuario.CLIENTE,
        nombre: 'Otro Cliente',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('keeps a role-wide notice unread for other recipients', async () => {
    const sub = new Types.ObjectId().toString();
    const id = new Types.ObjectId().toString();
    mockNotificacionModel.findOne.mockReturnValue({
      lean: () => ({ exec: jest.fn().mockResolvedValue({ rolDestino: 'cliente' }) }),
    });

    await service.marcarNotificacionLeida({ sub, rol: RolUsuario.CLIENTE, correo: 'qa@example.com', nombre: 'QA' }, id);

    expect(mockNotificacionModel.findOne).toHaveBeenCalledWith({
      _id: id,
      $or: [{ usuarioId: null, rolDestino: 'cliente' }, { usuarioId: new Types.ObjectId(sub) }],
    });
    expect(mockNotificacionModel.updateOne).not.toHaveBeenCalled();
    expect(mockRedisService.marcarNotificacionLeida).toHaveBeenCalledWith(sub, id);
  });

  it('no repite avisos ya guardados ni anuncia la llegada de un viaje terminado', async () => {
    const lista = (valor: unknown) => {
      const consulta: Record<string, jest.Mock> = {};
      for (const paso of ['sort', 'limit', 'populate', 'lean']) consulta[paso] = jest.fn(() => consulta);
      consulta.exec = jest.fn().mockResolvedValue(valor);
      return consulta;
    };
    const ayer = new Date(Date.now() - 86_400_000);
    const carga = (codigo: string, estado: string, llegadaEstimada: Date) => ({
      _id: new Types.ObjectId(), codigoContenedor: codigo, historialEventos: [],
      viajeId: { codigo: 'V-1', estado, fechas: { llegadaEstimada } },
    });
    mockNotificacionModel.find.mockReturnValue(lista([
      { _id: new Types.ObjectId(), tipo: 'retraso', titulo: 'Viaje retrasado', mensaje: '', codigoContenedor: '#CN-1', referenciaId: 'r1', leida: false, createdAt: ayer },
    ]));
    mockCargaModel.find.mockReturnValue(lista([
      carga('#CN-1', 'retrasado', ayer),
      carga('#CN-2', 'finalizado', ayer),
      carga('#CN-3', 'retrasado', ayer),
    ]));

    const avisos = await service.obtenerNotificacionesCliente({
      sub: String(new Types.ObjectId()), correo: 'c@c.ec', rol: RolUsuario.CLIENTE, nombre: 'C',
    });

    expect(avisos.map(({ codigoContenedor }) => codigoContenedor).sort()).toEqual(['#CN-1', '#CN-3']);
    expect(avisos.find(({ codigoContenedor }) => codigoContenedor === '#CN-1')?.referenciaId).toBe('r1');
    // La fecha es la del retraso, no la de la consulta.
    expect(avisos.find(({ codigoContenedor }) => codigoContenedor === '#CN-3')?.fecha).toEqual(ayer);
  });

  it('rejects notices outside the current recipient', async () => {
    mockNotificacionModel.findOne.mockReturnValue({
      lean: () => ({ exec: jest.fn().mockResolvedValue(null) }),
    });
    await expect(service.marcarNotificacionLeida({
      sub: new Types.ObjectId().toString(),
      rol: RolUsuario.CLIENTE,
      correo: 'qa@example.com',
      nombre: 'QA',
    }, new Types.ObjectId().toString())).rejects.toThrow('Notificación no encontrada');
    expect(mockNotificacionModel.updateOne).not.toHaveBeenCalled();
    expect(mockRedisService.marcarNotificacionLeida).not.toHaveBeenCalled();
  });

  describe('avisos de arribo próximo', () => {
    const DIA_MS = 24 * 60 * 60 * 1000;
    const cliente = {
      sub: new Types.ObjectId().toString(),
      correo: 'qa@example.com',
      rol: RolUsuario.CLIENTE,
      nombre: 'QA',
    };

    const crearCargaPoblada = (
      codigoContenedor: string,
      estado: string,
      diasParaLlegada: number,
    ) => ({
      _id: new Types.ObjectId(),
      codigoContenedor,
      viajeId: {
        codigo: `V-${codigoContenedor}`,
        estado,
        destinoId: { ciudad: 'Guayaquil' },
        fechas: {
          salida: new Date(Date.now() - 20 * DIA_MS),
          llegadaEstimada: new Date(Date.now() + diasParaLlegada * DIA_MS),
        },
      },
      historialEventos: [
        {
          estado: 'Desembarque en puerto',
          fecha: new Date(),
          ubicacion: 'Guayaquil',
          completado: true,
        },
      ],
    });

    const entregada = crearCargaPoblada('#CN-ENTREGADA', 'finalizado', -3);
    const entregadaAdelantada = crearCargaPoblada('#CN-ADELANTADA', 'finalizado', 2);
    const enCurso = crearCargaPoblada('#CN-ENCURSO', 'en_ruta', 3);
    const lejana = crearCargaPoblada('#CN-LEJANA', 'en_ruta', 20);

    beforeEach(() => {
      mockNotificacionModel.find.mockReturnValue({
        sort: () => ({
          limit: () => ({
            lean: () => ({ exec: jest.fn().mockResolvedValue([]) }),
          }),
        }),
      });
      mockNotificacionModel.updateMany.mockReturnValue({
        exec: jest.fn().mockResolvedValue({}),
      });
      mockCargaModel.find.mockReturnValue({
        populate: () => ({
          lean: () => ({
            exec: jest
              .fn()
              .mockResolvedValue([
                entregada,
                entregadaAdelantada,
                enCurso,
                lejana,
              ]),
          }),
        }),
      });
    });

    it('avisa solo de los envíos en curso con llegada próxima, no de los entregados', async () => {
      const avisos = await service.obtenerNotificacionesCliente(cliente);

      expect(avisos.filter((a) => a.tipo === 'arribo_proximo')).toEqual([
        {
          id: `notif-arribo-${String(enCurso._id)}`,
          tipo: 'arribo_proximo',
          titulo: 'Arribo estimado en 3 días',
          mensaje: 'Tu contenedor #CN-ENCURSO llegará pronto a Guayaquil.',
          codigoContenedor: '#CN-ENCURSO',
          referenciaId: null,
          fecha: expect.any(Date),
          leida: false,
        },
      ]);
    });

    it('conserva el último evento del timeline de los envíos entregados', async () => {
      const avisos = await service.obtenerNotificacionesCliente(cliente);

      expect(
        avisos
          .filter((a) => a.codigoContenedor === '#CN-ENTREGADA')
          .map((a) => a.id),
      ).toEqual([`notif-ev-${String(entregada._id)}`]);
    });

    it('marca como leídos exactamente los avisos que se muestran', async () => {
      const avisos = await service.obtenerNotificacionesCliente(cliente);
      const resultado = await service.marcarTodasNotificacionesLeidas(cliente);

      expect(resultado.totalMarcadas).toBe(avisos.length);
      expect(
        mockRedisService.marcarTodasNotificacionesLeidas,
      ).toHaveBeenCalledWith(
        cliente.sub,
        avisos.map((a) => a.id),
      );

      const idArribo = `notif-arribo-${String(enCurso._id)}`;
      await expect(
        service.marcarNotificacionLeida(cliente, idArribo),
      ).resolves.toEqual({ id: idArribo, leida: true });
    });
  });

  it('should push Redis alert and persist notifications when trip state changes to retrasado', async () => {
    const mockSave = jest.fn().mockResolvedValue(true);
    const viajeId = new Types.ObjectId();
    const clienteId = new Types.ObjectId();

    mockCargaModel.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue([
            { clienteId, codigoContenedor: '#CN-7741' },
          ]),
        }),
      }),
    });

    mockViajeModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: viajeId,
          codigo: 'V-2026-014',
          estado: 'en_ruta',
          fechas: {
            salida: new Date(),
            llegadaEstimada: new Date(),
          },
          save: mockSave,
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue({
                  _id: viajeId,
                  codigo: 'V-2026-014',
                  estado: 'retrasado',
                }),
              }),
            }),
          }),
        }),
      });

    await service.actualizarEstadoViaje(String(viajeId), {
      estado: 'retrasado',
    });

    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
    );
    expect(mockNotificacionModel.insertMany).toHaveBeenCalled();
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should return customs manifest for authorized client', async () => {
    const ownerId = new Types.ObjectId();
    const cargaId = new Types.ObjectId();

    mockCargaModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: cargaId,
        clienteId: ownerId,
        codigoContenedor: '#CN-9823',
      }),
    });

    mockCargaModel.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: cargaId,
            clienteId: ownerId,
            codigoContenedor: '#CN-9823',
            tipo: 'Seco',
            pesoToneladas: 24.5,
            numeroPrecinto: '#MSK-4409',
            valorFleteUSD: 5400,
            manifiestoAduanero: {
              numeroDocumento: 'BL-CN-9823-2026',
              partidaArancelaria: '8471.30.00.00',
              estadoAduana: 'declarado',
            },
            viajeId: null,
            historialEventos: [],
          }),
        }),
      }),
    });

    mockUsuarioModel.findById.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            nombre: 'Gary Industries',
            detallesPerfil: {
              empresa: 'Gary Industries',
              ruc: '0992345678001',
              direccionLegal: 'Av. 9 de Octubre 416',
            },
          }),
        }),
      }),
    });

    const manifest = await service.obtenerManifiestoCarga('#CN-9823', {
      sub: String(ownerId),
      correo: 'contacto@garyindustries.com',
      rol: RolUsuario.CLIENTE,
      nombre: 'Gary Industries',
    });

    expect(manifest.numeroDocumento).toBe('BL-CN-9823-2026');
    expect(manifest.consignatario.ruc).toBe('0992345678001');
    expect(manifest.contenedor.numeroPrecinto).toBe('#MSK-4409');
  });

  it('should return neutral defaults (no hardcoded demo values) when optional cargo/trip/client fields are missing', async () => {
    const ownerId = new Types.ObjectId();
    const cargaId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();

    mockCargaModel.findOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: cargaId,
        clienteId: ownerId,
        codigoContenedor: '#CN-1000',
      }),
    });

    mockCargaModel.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: cargaId,
            clienteId: ownerId,
            codigoContenedor: '#CN-1000',
            tipo: 'Seco',
            pesoToneladas: 10,
            viajeId: {
              _id: viajeId,
              codigo: 'V-2026-NEUTRAL',
              fechas: {
                salida: new Date('2026-11-01T00:00:00.000Z'),
                llegadaEstimada: new Date('2026-11-15T00:00:00.000Z'),
              },
              estado: 'programado',
            },
            historialEventos: [],
          }),
        }),
      }),
    });

    mockUsuarioModel.findById.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
    });

    const manifest = await service.obtenerManifiestoCarga('#CN-1000', {
      sub: String(ownerId),
      correo: 'cliente@example.com',
      rol: RolUsuario.CLIENTE,
      nombre: 'Cliente Test',
    });

    expect(manifest.partidaArancelaria).toBe('N/A');
    expect(manifest.estadoAduana).toBe('pendiente');
    expect(manifest.consignatario).toEqual({
      nombre: 'N/A',
      empresa: 'N/A',
      ruc: 'N/A',
      direccionLegal: 'N/A',
    });
    expect(manifest.contenedor.numeroPrecinto).toBe('N/A');
    expect(manifest.embarque?.capitan).toBe('Sin asignar');
    expect(manifest.embarque?.velocidadNudos).toBe(0);
  });

  it('should persist cotizacionId when creating cargo and update voyage resumenCarga', async () => {
    const viajeId = new Types.ObjectId();
    const clienteId = new Types.ObjectId();
    const mockViajeSave = jest.fn().mockResolvedValue(true);
    const viajeDoc = {
      _id: viajeId,
      resumenCarga: { contenedores: 1, toneladas: 10 },
      save: mockViajeSave,
    };

    mockCargaModel.findOne.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      }),
    });
    mockUsuarioModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ _id: clienteId }),
      }),
    });
    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(viajeDoc),
    });
    mockCargaModel.create.mockImplementation((payload: Record<string, unknown>) =>
      Promise.resolve({ _id: new Types.ObjectId(), ...payload }),
    );

    const created = await service.crearCarga({
      viajeId: String(viajeId),
      clienteId: String(clienteId),
      codigoContenedor: 'CN-8801',
      tipo: 'Seco',
      pesoToneladas: 15.5,
      cotizacionId: '672f0b9f91a24d0012ab34ff',
    });

    expect(mockCargaModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        codigoContenedor: '#CN-8801',
        cotizacionId: '672f0b9f91a24d0012ab34ff',
      }),
    );
    expect(created.cotizacionId).toBe('672f0b9f91a24d0012ab34ff');
    expect(viajeDoc.resumenCarga).toEqual({ contenedores: 2, toneladas: 25.5 });
    expect(mockViajeSave).toHaveBeenCalled();
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should update cargo, transfer resumenCarga between voyages clamped >= 0, and invalidate KPI cache', async () => {
    const cargaId = new Types.ObjectId();
    const oldViajeId = new Types.ObjectId();
    const newViajeId = new Types.ObjectId();
    const mockCargaSave = jest.fn().mockResolvedValue(true);
    const mockOldViajeSave = jest.fn().mockResolvedValue(true);
    const mockNewViajeSave = jest.fn().mockResolvedValue(true);

    const cargaDoc = {
      _id: cargaId,
      viajeId: oldViajeId,
      clienteId: new Types.ObjectId(),
      codigoContenedor: '#CN-4001',
      tipo: 'Seco',
      pesoToneladas: 25,
      manifiestoAduanero: {
        numeroDocumento: 'BL-CN-4001-2026',
        fechaEmision: new Date(),
        partidaArancelaria: '8471.30.00.00',
        estadoAduana: 'declarado',
      },
      save: mockCargaSave,
    };

    const oldViaje = {
      _id: oldViajeId,
      resumenCarga: { contenedores: 0, toneladas: 10 },
      save: mockOldViajeSave,
    };
    const newViaje = {
      _id: newViajeId,
      resumenCarga: { contenedores: 2, toneladas: 40 },
      save: mockNewViajeSave,
    };

    mockCargaModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(cargaDoc),
    });
    mockViajeModel.findById
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(newViaje) })
      .mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(oldViaje) });

    await service.actualizarCarga(String(cargaId), {
      viajeId: String(newViajeId),
      pesoToneladas: 30,
      estadoAduana: 'liberado',
      cotizacionId: 'quote-123',
    });

    expect(oldViaje.resumenCarga).toEqual({ contenedores: 0, toneladas: 0 });
    expect(newViaje.resumenCarga).toEqual({ contenedores: 3, toneladas: 70 });
    expect(cargaDoc.pesoToneladas).toBe(30);
    expect(cargaDoc.manifiestoAduanero.estadoAduana).toBe('liberado');
    expect(mockCargaSave).toHaveBeenCalled();
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should delete cargo, decrement voyage resumenCarga clamped >= 0, and invalidate KPI cache', async () => {
    const cargaId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();
    const mockViajeSave = jest.fn().mockResolvedValue(true);
    const viajeDoc = {
      _id: viajeId,
      resumenCarga: { contenedores: 1, toneladas: 12 },
      save: mockViajeSave,
    };

    mockCargaModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: cargaId,
        viajeId,
        codigoContenedor: '#CN-9001',
        pesoToneladas: 20,
      }),
    });
    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(viajeDoc),
    });
    mockCargaModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: cargaId }),
    });

    const result = await service.eliminarCarga(String(cargaId));

    expect(result).toEqual({
      eliminado: true,
      id: String(cargaId),
      codigoContenedor: '#CN-9001',
    });
    expect(viajeDoc.resumenCarga).toEqual({ contenedores: 0, toneladas: 0 });
    expect(mockViajeSave).toHaveBeenCalled();
    expect(mockCargaModel.findByIdAndDelete).toHaveBeenCalledWith(cargaId);
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should update a timeline milestone by valid index and reject invalid or out-of-range index', async () => {
    const cargaId = new Types.ObjectId();
    const mockSave = jest.fn().mockResolvedValue(true);
    const mockMarkModified = jest.fn();
    const cargaDoc = {
      _id: cargaId,
      codigoContenedor: '#CN-3300',
      historialEventos: [
        {
          estado: 'En tránsito',
          ubicacion: 'Océano Pacífico',
          descripcion: 'Navegando',
          fecha: new Date('2026-11-01T10:00:00.000Z'),
          completado: false,
        },
      ],
      markModified: mockMarkModified,
      save: mockSave,
    };

    mockCargaModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(cargaDoc),
    });

    await expect(
      service.actualizarEventoTimeline(String(cargaId), -1, {
        completado: true,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.actualizarEventoTimeline(String(cargaId), '5', {
        completado: true,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.actualizarEventoTimeline(String(cargaId), 'abc', {
        completado: true,
      }),
    ).rejects.toThrow(BadRequestException);

    const updated = await service.actualizarEventoTimeline(
      String(cargaId),
      '0',
      {
        estado: 'Arribo a puerto',
        ubicacion: 'Guayaquil (ECU)',
        completado: true,
      },
    );

    expect(updated.historialEventos[0].estado).toBe('Arribo a puerto');
    expect(updated.historialEventos[0].ubicacion).toBe('Guayaquil (ECU)');
    expect(updated.historialEventos[0].completado).toBe(true);
    expect(mockMarkModified).toHaveBeenCalledWith('historialEventos');
    expect(mockSave).toHaveBeenCalled();
  });

  describe('referential and domain validations', () => {
    it('crearCarga rejects with NotFoundException (404) when clienteId does not exist', async () => {
      mockCargaModel.findOne.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });
      mockUsuarioModel.findById.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });

      await expect(
        service.crearCarga({
          viajeId: new Types.ObjectId().toHexString(),
          clienteId: new Types.ObjectId().toHexString(),
          codigoContenedor: 'CN-4041',
          tipo: 'Seco',
          pesoToneladas: 12,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(mockCargaModel.create).not.toHaveBeenCalled();
    });

    it('crearCarga rejects with NotFoundException (404) when viajeId does not exist', async () => {
      const clienteId = new Types.ObjectId();
      mockCargaModel.findOne.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });
      mockUsuarioModel.findById.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: clienteId }) }),
      });
      mockViajeModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      });

      await expect(
        service.crearCarga({
          viajeId: new Types.ObjectId().toHexString(),
          clienteId: String(clienteId),
          codigoContenedor: 'CN-4042',
          tipo: 'Seco',
          pesoToneladas: 12,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(mockCargaModel.create).not.toHaveBeenCalled();
    });

    it('crearCarga maps Mongo duplicate key (11000) to ConflictException (409)', async () => {
      const clienteId = new Types.ObjectId();
      const viajeId = new Types.ObjectId();
      mockCargaModel.findOne.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });
      mockUsuarioModel.findById.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: clienteId }) }),
      });
      mockViajeModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue({ _id: viajeId, resumenCarga: { contenedores: 0, toneladas: 0 }, save: jest.fn() }),
      });
      mockCargaModel.create.mockRejectedValue({ code: 11000 });

      await expect(
        service.crearCarga({
          viajeId: String(viajeId),
          clienteId: String(clienteId),
          codigoContenedor: 'CN-DUP1',
          tipo: 'Seco',
          pesoToneladas: 10,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('crearViaje rejects with BadRequestException (400) when origenId === destinoId or arrival <= departure', async () => {
      const samePort = new Types.ObjectId().toHexString();
      const otherPort = new Types.ObjectId().toHexString();
      const buqueId = new Types.ObjectId().toHexString();

      await expect(
        service.crearViaje({
          codigo: 'V-2026-ERR1',
          buqueId,
          origenId: samePort,
          destinoId: samePort,
          fechaSalida: '2026-11-10T08:00:00.000Z',
          fechaLlegadaEstimada: '2026-11-20T08:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.crearViaje({
          codigo: 'V-2026-ERR2',
          buqueId,
          origenId: samePort,
          destinoId: otherPort,
          fechaSalida: '2026-11-20T08:00:00.000Z',
          fechaLlegadaEstimada: '2026-11-20T08:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.crearViaje({
          codigo: 'V-2026-ERR3',
          buqueId,
          origenId: samePort,
          destinoId: otherPort,
          fechaSalida: '2026-11-25T08:00:00.000Z',
          fechaLlegadaEstimada: '2026-11-20T08:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('crearViaje rejects with NotFoundException (404) when buque, origen or destino do not exist', async () => {
      const buqueId = new Types.ObjectId().toHexString();
      const origenId = new Types.ObjectId().toHexString();
      const destinoId = new Types.ObjectId().toHexString();
      const baseDto = {
        codigo: 'V-2026-404',
        buqueId,
        origenId,
        destinoId,
        fechaSalida: '2026-11-10T08:00:00.000Z',
        fechaLlegadaEstimada: '2026-11-25T08:00:00.000Z',
      };

      mockViajeModel.findOne.mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });

      // Missing buque
      mockBuqueModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });
      mockPuertoModel.findById
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: origenId }) }) })
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: destinoId }) }) });
      await expect(service.crearViaje(baseDto)).rejects.toThrow(NotFoundException);

      // Missing origen
      mockBuqueModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: buqueId }) }),
      });
      mockPuertoModel.findById
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }) })
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: destinoId }) }) });
      await expect(service.crearViaje(baseDto)).rejects.toThrow(NotFoundException);

      // Missing destino
      mockBuqueModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: buqueId }) }),
      });
      mockPuertoModel.findById
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({ _id: origenId }) }) })
        .mockReturnValueOnce({ lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }) });
      await expect(service.crearViaje(baseDto)).rejects.toThrow(NotFoundException);

      expect(mockViajeModel.create).not.toHaveBeenCalled();
    });

    it('actualizarViaje validates distinct ports, arrival > departure, and referenced entities', async () => {
      const viajeId = new Types.ObjectId();
      const origenId = new Types.ObjectId();
      const destinoId = new Types.ObjectId();
      const viajeDoc = {
        _id: viajeId,
        codigo: 'V-2026-UPD',
        buqueId: new Types.ObjectId(),
        origenId,
        destinoId,
        fechas: {
          salida: new Date('2026-11-10T08:00:00.000Z'),
          llegadaEstimada: new Date('2026-11-25T08:00:00.000Z'),
        },
        save: jest.fn(),
      };

      mockViajeModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(viajeDoc),
      });

      await expect(
        service.actualizarViaje(String(viajeId), { origenId: String(destinoId) }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.actualizarViaje(String(viajeId), {
          fechaLlegadaEstimada: '2026-11-05T08:00:00.000Z',
        }),
      ).rejects.toThrow(BadRequestException);

      mockBuqueModel.findById.mockReturnValueOnce({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) }),
      });
      await expect(
        service.actualizarViaje(String(viajeId), {
          buqueId: new Types.ObjectId().toHexString(),
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
