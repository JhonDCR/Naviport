import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { SupportService } from './support.service';
import {
  AuditoriaLog,
  Notificacion,
  TicketSoporte,
} from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { RolUsuario } from '../../common/enums/rol.enum';

describe('SupportService', () => {
  let service: SupportService;

  const mockTicketModel = {
    countDocuments: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(2),
    }),
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
  };

  const mockNotificacionModel = {
    create: jest.fn().mockResolvedValue({}),
  };

  const mockAuditoriaLogModel = {
    create: jest.fn().mockResolvedValue({}),
  };

  const mockRedisService = {
    registrarAuditoria: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SupportService,
        {
          provide: getModelToken(TicketSoporte.name),
          useValue: mockTicketModel,
        },
        {
          provide: getModelToken(Notificacion.name),
          useValue: mockNotificacionModel,
        },
        {
          provide: getModelToken(AuditoriaLog.name),
          useValue: mockAuditoriaLogModel,
        },
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<SupportService>(SupportService);
  });

  it('should create support ticket with collision-resistant code, retry on E11000, notify target role and record audit log', async () => {
    const userId = new Types.ObjectId();
    const ticketId = new Types.ObjectId();

    mockTicketModel.create
      .mockRejectedValueOnce({ code: 11000, message: 'E11000 duplicate key' })
      .mockImplementationOnce((doc: Record<string, unknown>) =>
        Promise.resolve({
          _id: ticketId,
          ...doc,
        }),
      );

    const ticket = await service.crearTicket(
      {
        sub: String(userId),
        correo: 'contacto@garyindustries.com',
        rol: RolUsuario.CLIENTE,
        nombre: 'Gary Industries',
      },
      {
        tipo: 'agente_aduanas',
        asunto: 'Consulta de aduana',
        mensaje: 'Requerimos confirmar documentos previos al arribo en puerto.',
        codigoContenedor: '#CN-9823',
        prioridad: 'alta',
      },
    );

    expect(mockTicketModel.countDocuments).not.toHaveBeenCalled();
    expect(mockTicketModel.create).toHaveBeenCalledTimes(2);
    expect(ticket.codigo).toMatch(/^TKT-\d{4}-[0-9A-Z]{10}$/);
    expect(mockNotificacionModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        rolDestino: 'gerente',
        tipo: 'soporte',
      }),
    );
    expect(mockAuditoriaLogModel.create).toHaveBeenCalled();
  });

  it('should list tickets as array by default and return paginated object when page/limit are provided', async () => {
    const sampleTickets = [{ _id: new Types.ObjectId(), codigo: 'TKT-2026-ABCD123456' }];
    const mockSkip = jest.fn().mockReturnThis();
    const mockLimit = jest.fn().mockReturnThis();
    const mockFindChain = {
      populate: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      skip: mockSkip,
      limit: mockLimit,
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(sampleTickets),
      }),
    };
    mockTicketModel.find.mockReturnValue(mockFindChain);
    mockTicketModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(25),
    });

    const plainList = await service.listarTickets({ estado: 'abierto' });
    expect(Array.isArray(plainList)).toBe(true);
    expect(plainList).toEqual(sampleTickets);
    expect(mockSkip).not.toHaveBeenCalled();

    const paginated = await service.listarTickets({
      estado: 'abierto',
      page: 2,
      limit: 10,
    });
    expect(mockSkip).toHaveBeenCalledWith(10);
    expect(mockLimit).toHaveBeenCalledWith(10);
    expect(paginated).toEqual({
      items: sampleTickets,
      pagination: {
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
      },
    });
  });

  it('should respond to ticket and notify requesting user', async () => {
    const ticketId = new Types.ObjectId();
    const requesterId = new Types.ObjectId();
    const adminId = new Types.ObjectId();
    const mockSave = jest.fn().mockResolvedValue(true);

    mockTicketModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: ticketId,
          codigo: 'TKT-2026-001',
          usuarioId: requesterId,
          codigoContenedor: '#CN-9823',
          estado: 'abierto',
          save: mockSave,
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue({
                _id: ticketId,
                codigo: 'TKT-2026-001',
                estado: 'resuelto',
                respuesta: 'Manifiesto validado en ECUAPASS.',
              }),
            }),
          }),
        }),
      });

    const updated = await service.responderTicket(
      String(ticketId),
      {
        respuesta: 'Manifiesto validado en ECUAPASS.',
        estado: 'resuelto',
      },
      {
        sub: String(adminId),
        correo: 'admin@naviport.com',
        rol: RolUsuario.ADMIN,
        nombre: 'Admin',
      },
    );

    expect(updated?.estado).toBe('resuelto');
    expect(mockNotificacionModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        usuarioId: requesterId,
        tipo: 'soporte',
      }),
    );
  });
});
