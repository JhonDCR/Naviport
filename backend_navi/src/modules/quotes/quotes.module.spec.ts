import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { QuotesService } from './quotes.module';
import { Notificacion } from '../../database/schemas/notificacion.schema';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';

describe('QuotesService', () => {
  let service: QuotesService;

  const mockQuoteModel = {
    create: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateOne: jest.fn(),
  };

  const mockNoticeModel = {
    create: jest.fn().mockResolvedValue({}),
    updateOne: jest.fn().mockResolvedValue({}),
  };

  const clientUser: JwtPayload = {
    sub: new Types.ObjectId().toHexString(),
    correo: 'cliente@empresa.com',
    rol: RolUsuario.CLIENTE,
    nombre: 'Importadora Pacífico',
  };

  const adminUser: JwtPayload = {
    sub: new Types.ObjectId().toHexString(),
    correo: 'admin@naviport.com',
    rol: RolUsuario.ADMIN,
    nombre: 'Admin NaviPort',
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QuotesService,
        { provide: getModelToken('WebQuote'), useValue: mockQuoteModel },
        { provide: getModelToken(Notificacion.name), useValue: mockNoticeModel },
      ],
    }).compile();

    service = module.get<QuotesService>(QuotesService);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  it('rejects creating a quote when origin and destination match', async () => {
    await expect(
      service.create(
        {
          origen: 'Guayaquil',
          destino: 'guayaquil',
          tipo: 'seco',
          cantidad: 2,
        },
        clientUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('accepts an approved quote and notifies admin with client, route, and USD amount', async () => {
    const quoteId = new Types.ObjectId().toHexString();
    const approvedQuote = {
      _id: new Types.ObjectId(quoteId),
      clienteId: clientUser.sub,
      clienteNombre: clientUser.nombre,
      origen: 'Shanghai',
      destino: 'Guayaquil',
      tipo: 'seco',
      cantidad: 3,
      estado: 'aprobada',
      montoUSD: 14500,
    };

    mockQuoteModel.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(approvedQuote),
    });

    mockQuoteModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...approvedQuote,
        aceptadaEn: new Date(),
      }),
    });

    const result = await service.accept(quoteId, clientUser);

    expect(result.aceptadaEn).toBeDefined();
    expect(mockNoticeModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        rolDestino: 'admin',
        tipo: 'sistema',
        titulo: 'Cotización aceptada por cliente',
        referenciaId: quoteId,
      }),
    );

    const createdNotice = mockNoticeModel.create.mock.calls[0][0] as {
      mensaje: string;
    };
    expect(createdNotice.mensaje).toContain('Importadora Pacífico');
    expect(createdNotice.mensaje).toContain('Shanghai -> Guayaquil');
    expect(createdNotice.mensaje).toContain('14500');
  });

  it('rejects accepting a quote that is not approved', async () => {
    const quoteId = new Types.ObjectId().toHexString();
    mockQuoteModel.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        _id: new Types.ObjectId(quoteId),
        clienteId: clientUser.sub,
        estado: 'pendiente',
      }),
    });

    await expect(service.accept(quoteId, clientUser)).rejects.toThrow(
      ConflictException,
    );
    expect(mockNoticeModel.create).not.toHaveBeenCalled();
  });

  it('notifies admin when simulated payment is approved', async () => {
    const quoteId = new Types.ObjectId().toHexString();
    const acceptedQuote = {
      _id: new Types.ObjectId(quoteId),
      clienteId: clientUser.sub,
      clienteNombre: clientUser.nombre,
      origen: 'Miami',
      destino: 'Guayaquil',
      tipo: 'refrigerado',
      cantidad: 1,
      estado: 'aprobada',
      montoUSD: 6200,
      aceptadaEn: new Date(),
    };

    mockQuoteModel.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(acceptedQuote),
    });

    mockQuoteModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...acceptedQuote,
        pagoSimulado: {
          estado: 'aprobado',
          referencia: 'SIM-TEST',
          fecha: new Date(),
          montoUSD: 6200,
          simulado: true,
        },
      }),
    });

    const result = await service.simulatePayment(
      quoteId,
      { resultado: 'aprobado' },
      clientUser,
    );

    expect(result.pagoSimulado?.estado).toBe('aprobado');
    expect(mockNoticeModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        rolDestino: 'admin',
        tipo: 'sistema',
        titulo: 'Pago simulado aprobado en cotización',
        referenciaId: quoteId,
      }),
    );

    const createdNotice = mockNoticeModel.create.mock.calls[0][0] as {
      mensaje: string;
    };
    expect(createdNotice.mensaje.toLowerCase()).toContain('creación manual');
    const approvedUpdate = mockQuoteModel.findOneAndUpdate.mock.calls[0][1] as {
      $set: Record<string, unknown>;
      $unset?: Record<string, unknown>;
    };
    expect(approvedUpdate.$set.comprobanteSimulado).toBeDefined();
    expect(approvedUpdate.$unset).toBeUndefined();
  });

  it('does NOT notify admin when simulated payment is rejected', async () => {
    const quoteId = new Types.ObjectId().toHexString();
    const acceptedQuote = {
      _id: new Types.ObjectId(quoteId),
      clienteId: clientUser.sub,
      clienteNombre: clientUser.nombre,
      origen: 'Miami',
      destino: 'Guayaquil',
      tipo: 'seco',
      cantidad: 1,
      estado: 'aprobada',
      montoUSD: 3000,
      aceptadaEn: new Date(),
    };

    mockQuoteModel.findOne.mockReturnValue({
      lean: jest.fn().mockResolvedValue(acceptedQuote),
    });

    mockQuoteModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockResolvedValue({
        ...acceptedQuote,
        pagoSimulado: {
          estado: 'rechazado',
          referencia: 'SIM-FAIL',
          fecha: new Date(),
          montoUSD: 3000,
          simulado: true,
        },
      }),
    });

    await service.simulatePayment(
      quoteId,
      { resultado: 'rechazado' },
      clientUser,
    );

    expect(mockNoticeModel.create).not.toHaveBeenCalled();
    const rejectedUpdate = mockQuoteModel.findOneAndUpdate.mock.calls[0][1] as {
      $set: Record<string, unknown>;
      $unset?: Record<string, unknown>;
    };
    expect(rejectedUpdate.$unset).toEqual({ comprobanteSimulado: '' });
    expect('comprobanteSimulado' in rejectedUpdate.$set).toBe(false);
  });

  it('decides a pending quote and rejects invalid amounts on rejected decisions', async () => {
    const quoteId = new Types.ObjectId().toHexString();

    await expect(
      service.decide(
        quoteId,
        { estado: 'rechazada', mensaje: 'Sin cupo', montoUSD: 100 },
        adminUser,
      ),
    ).rejects.toThrow(BadRequestException);

    mockQuoteModel.findOneAndUpdate.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      }),
    });
    mockQuoteModel.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.decide(
        quoteId,
        { estado: 'aprobada', mensaje: 'Aprobada', montoUSD: 5000 },
        adminUser,
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
