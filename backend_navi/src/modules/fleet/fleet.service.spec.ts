import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PuertosGeoService } from '../geo/puertos-geo.service';
import { FleetService } from './fleet.service';
import { Buque, Mantenimiento, Puerto, Viaje } from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';

describe('FleetService', () => {
  let service: FleetService;

  const mockRedisService = {
    agregarAlerta: jest.fn(),
    eliminarAlerta: jest.fn(),
    invalidarKpiResumen: jest.fn(),
  };

  const mockBuqueModel = {
    find: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const mockPuertoModel = {
    find: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const mockMantenimientoModel = {
    find: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const mockViajeModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FleetService,
        { provide: getModelToken(Buque.name), useValue: mockBuqueModel },
        { provide: getModelToken(Puerto.name), useValue: mockPuertoModel },
        {
          provide: getModelToken(Mantenimiento.name),
          useValue: mockMantenimientoModel,
        },
        { provide: getModelToken(Viaje.name), useValue: mockViajeModel },
        { provide: RedisService, useValue: mockRedisService },
        { provide: PuertosGeoService, useValue: { alGuardarPuerto: jest.fn() } },
      ],
    }).compile();

    service = module.get<FleetService>(FleetService);
  });

  it('should create ship and invalidate KPI cache in Redis', async () => {
    mockBuqueModel.create.mockResolvedValue({
      nombre: 'MSC Gülsün',
      imo: 'IMO-9839430',
      estado: 'activo',
    });

    const buque = await service.crearBuque({
      nombre: 'MSC Gülsün',
      imo: 'IMO-9839430',
      tipo: 'Portacontenedores',
      capacidadToneladas: 52000,
      bandera: 'Panamá',
      estado: 'activo',
    });

    expect(buque.imo).toBe('IMO-9839430');
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should clear overdue maintenance alert in Redis and reactivate ship when maintenance is completed', async () => {
    const buqueId = new Types.ObjectId();
    const mantId = new Types.ObjectId();
    const mockMantSave = jest.fn().mockResolvedValue(true);
    const mockBuqueSave = jest.fn().mockResolvedValue(true);

    mockMantenimientoModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: mantId,
          buqueId,
          estado: 'pendiente',
          fechas: { programada: new Date() },
          save: mockMantSave,
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: mantId,
              estado: 'completado',
            }),
          }),
        }),
      });

    mockBuqueModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: buqueId,
        imo: 'IMO-9876543',
        estado: 'mantenimiento',
        save: mockBuqueSave,
      }),
    });

    await service.actualizarEstadoMantenimiento(String(mantId), {
      estado: 'completado',
    });

    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'mantenimiento_vencido:IMO-9876543',
    );
    expect(mockBuqueSave).toHaveBeenCalled();
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should reject deleting a ship that has associated voyages', async () => {
    const buqueId = new Types.ObjectId();

    mockBuqueModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: buqueId,
          imo: 'IMO-9812345',
        }),
      }),
    });

    mockViajeModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(2),
    });

    await expect(service.eliminarBuque(String(buqueId))).rejects.toThrow(
      ConflictException,
    );
  });

  it('should update maintenance record and clear Redis overdue alert when rescheduled to future or completed', async () => {
    const buqueId = new Types.ObjectId();
    const mantId = new Types.ObjectId();
    const mockMantSave = jest.fn().mockResolvedValue(true);
    const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const mantDoc = {
      _id: mantId,
      buqueId,
      tipo: 'preventivo',
      descripcion: 'Inicial',
      costoUSD: 10000,
      responsable: 'Taller A',
      estado: 'pendiente',
      fechas: { programada: new Date(Date.now() - 86400000) },
      save: mockMantSave,
    };

    mockMantenimientoModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue(mantDoc),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              _id: mantId,
              tipo: 'correctivo',
              costoUSD: 14500,
              estado: 'pendiente',
            }),
          }),
        }),
      });

    mockBuqueModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: buqueId,
        imo: 'IMO-9991112',
        estado: 'activo',
        save: jest.fn(),
      }),
    });

    const updated = await service.actualizarMantenimiento(String(mantId), {
      tipo: 'correctivo',
      descripcion: 'Reprogramado para próxima ventana',
      costoUSD: 14500,
      fechaProgramada: futureDate,
    });

    expect(updated?.tipo).toBe('correctivo');
    expect(mantDoc.costoUSD).toBe(14500);
    expect(mockMantSave).toHaveBeenCalled();
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'mantenimiento_vencido:IMO-9991112',
    );
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should throw NotFoundException (404) when scheduling maintenance for non-existent ship', async () => {
    const missingBuqueId = new Types.ObjectId().toHexString();
    mockBuqueModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue(null),
      }),
    });

    await expect(
      service.programarMantenimiento({
        buqueId: missingBuqueId,
        tipo: 'preventivo',
        fechaProgramada: '2026-12-20T08:00:00.000Z',
      }),
    ).rejects.toThrow(NotFoundException);
    expect(mockMantenimientoModel.create).not.toHaveBeenCalled();
  });

  it('should schedule maintenance and push overdue alert when ship exists and date is past', async () => {
    const buqueId = new Types.ObjectId();
    const pastDate = new Date(Date.now() - 86400000).toISOString();

    mockBuqueModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({ _id: buqueId, imo: 'IMO-5554443' }),
      }),
    });
    mockMantenimientoModel.create.mockResolvedValue({
      _id: new Types.ObjectId(),
      buqueId,
      tipo: 'correctivo',
      estado: 'pendiente',
    });

    const created = await service.programarMantenimiento({
      buqueId: String(buqueId),
      tipo: 'correctivo',
      fechaProgramada: pastDate,
    });

    expect(created.tipo).toBe('correctivo');
    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'mantenimiento_vencido:IMO-5554443',
    );
  });

  it('should map Mongo duplicate key (11000) to ConflictException (409) in crearBuque', async () => {
    mockBuqueModel.create.mockRejectedValue({ code: 11000 });

    await expect(
      service.crearBuque({
        nombre: 'Duplicado',
        imo: 'IMO-9839430',
        tipo: 'Portacontenedores',
        capacidadToneladas: 40000,
        bandera: 'Panamá',
        estado: 'activo',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should map Mongo duplicate key (11000) to ConflictException (409) in actualizarBuque', async () => {
    const buqueId = new Types.ObjectId();
    mockBuqueModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: buqueId,
        nombre: 'Ship A',
        imo: 'IMO-1111111',
        estado: 'activo',
        save: jest.fn().mockRejectedValue({ code: 11000 }),
        toObject: jest.fn(),
      }),
    });

    await expect(
      service.actualizarBuque(String(buqueId), { imo: 'IMO-9839430' }),
    ).rejects.toThrow(ConflictException);
  });
});
