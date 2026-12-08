import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import * as fsPromises from 'fs/promises';
import { IncidentsService } from './incidents.service';
import {
  AuditoriaLog,
  Imagen,
  Incidente,
  Notificacion,
  Turno,
  Viaje,
} from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';

describe('IncidentsService', () => {
  let service: IncidentsService;

  const mockRedisService = {
    agregarAlerta: jest.fn(),
    eliminarAlerta: jest.fn(),
    invalidarKpiResumen: jest.fn(),
    registrarAuditoria: jest.fn().mockResolvedValue(undefined),
  };

  const mockIncidenteModel = {
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
    findByIdAndDelete: jest.fn(),
    countDocuments: jest.fn(),
  };

  const mockViajeModel = {
    findById: jest.fn(),
  };

  const mockImagenModel = {
    create: jest.fn(),
  };

  const mockTurnoModel = {
    findOneAndUpdate: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    }),
  };

  const mockNotificacionModel = {
    create: jest.fn().mockResolvedValue({}),
  };

  const mockAuditoriaLogModel = {
    create: jest.fn().mockResolvedValue({}),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IncidentsService,
        { provide: getModelToken(Incidente.name), useValue: mockIncidenteModel },
        { provide: getModelToken(Viaje.name), useValue: mockViajeModel },
        { provide: getModelToken(Imagen.name), useValue: mockImagenModel },
        { provide: getModelToken(Turno.name), useValue: mockTurnoModel },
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

    service = module.get<IncidentsService>(IncidentsService);
  });

  it('should report critical incident, mark trip as retrasado, save photo evidence and push Redis alert', async () => {
    const viajeId = new Types.ObjectId();
    const buqueId = new Types.ObjectId();
    const operadorId = new Types.ObjectId();
    const incidenteId = new Types.ObjectId();
    const imagenId = new Types.ObjectId();
    const mockViajeSave = jest.fn().mockResolvedValue(true);

    mockIncidenteModel.create.mockResolvedValue({
      _id: incidenteId,
      viajeId,
      buqueId,
      operadorId,
      tipo: 'averia',
      descripcion: 'Precinto roto en contenedor refrigerado',
      gravedad: 'alta',
    });

    mockImagenModel.create.mockResolvedValue({
      _id: imagenId,
      rutaArchivo: '/uploads/incidents/test-evidencia.jpg',
    });

    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: viajeId,
        codigo: 'V-2026-014',
        estado: 'en_ruta',
        save: mockViajeSave,
      }),
    });

    const mkdirSpy = jest.spyOn(fsPromises, 'mkdir').mockResolvedValue(undefined);
    const writeFileSpy = jest
      .spyOn(fsPromises, 'writeFile')
      .mockResolvedValue(undefined);

    const result = await service.reportarIncidente(
      {
        viajeId: String(viajeId),
        buqueId: String(buqueId),
        tipo: 'averia',
        descripcion: 'Precinto roto en contenedor refrigerado',
        gravedad: 'alta',
        codigoContenedor: '#CN-9823',
      },
      String(operadorId),
      {
        originalname: 'test-evidencia.jpg',
        buffer: Buffer.from('fake-image-bytes'),
      },
    );

    expect(mkdirSpy).toHaveBeenCalled();
    expect(writeFileSpy).toHaveBeenCalled();
    expect(mockViajeSave).toHaveBeenCalled();
    expect(mockImagenModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoEntidad: 'incidente',
      }),
    );
    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
    );
    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'averia_detectada:#CN-9823',
    );
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
    expect(result.evidenciaImagen).toEqual({
      id: String(imagenId),
      rutaArchivo: '/uploads/incidents/test-evidencia.jpg',
    });
    mkdirSpy.mockRestore();
    writeFileSpy.mockRestore();
  });

  it('should NOT create an Imagen document when no photo buffer is uploaded (even with codigoContenedor)', async () => {
    const viajeId = new Types.ObjectId();
    const buqueId = new Types.ObjectId();
    const operadorId = new Types.ObjectId();
    const incidenteId = new Types.ObjectId();

    mockIncidenteModel.create.mockResolvedValue({
      _id: incidenteId,
      viajeId,
      buqueId,
      operadorId,
      tipo: 'aduana',
      descripcion: 'Retención documental sin fotografía adjunta',
      gravedad: 'media',
    });

    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: viajeId,
        codigo: 'V-2026-022',
        estado: 'en_ruta',
        save: jest.fn(),
      }),
    });

    const resultWithoutFile = await service.reportarIncidente(
      {
        viajeId: String(viajeId),
        buqueId: String(buqueId),
        tipo: 'clima',
        descripcion: 'Marejada en ruta sin fotografía adjunta',
        gravedad: 'media',
        codigoContenedor: '#CN-9823',
      },
      String(operadorId),
    );

    expect(resultWithoutFile.evidenciaImagen).toBeNull();
    expect(mockImagenModel.create).not.toHaveBeenCalled();

    const resultWithEmptyBuffer = await service.reportarIncidente(
      {
        viajeId: String(viajeId),
        buqueId: String(buqueId),
        tipo: 'clima',
        descripcion: 'Archivo vacío adjunto',
        gravedad: 'baja',
        codigoContenedor: '#CN-9823',
      },
      String(operadorId),
      { originalname: 'empty.jpg', buffer: Buffer.alloc(0) },
    );

    expect(resultWithEmptyBuffer.evidenciaImagen).toBeNull();
    expect(mockImagenModel.create).not.toHaveBeenCalled();
  });

  it('should resolve incident, restore voyage state and remove associated Redis alerts when no other open incidents remain', async () => {
    const incidenteId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();
    const adminId = new Types.ObjectId();
    const mockIncidenteSave = jest.fn().mockResolvedValue(true);
    const mockViajeSave = jest.fn().mockResolvedValue(true);
    const viajeDoc = {
      _id: viajeId,
      codigo: 'V-2026-014',
      estado: 'retrasado',
      save: mockViajeSave,
    };

    mockIncidenteModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: incidenteId,
          viajeId,
          tipo: 'averia',
          gravedad: 'alta',
          codigoContenedor: '#CN-9823',
          estado: 'abierto',
          save: mockIncidenteSave,
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue({
                  _id: incidenteId,
                  estado: 'resuelto',
                }),
              }),
            }),
          }),
        }),
      });

    mockIncidenteModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(0),
    });

    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(viajeDoc),
    });

    const updated = await service.actualizarEstadoIncidente(
      String(incidenteId),
      { estado: 'resuelto' },
      String(adminId),
    );

    expect(updated?.estado).toBe('resuelto');
    expect(viajeDoc.estado).toBe('en_ruta');
    expect(mockViajeSave).toHaveBeenCalled();
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
    );
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'incidente_averia:V-2026-014',
    );
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'averia_detectada:#CN-9823',
    );
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should keep voyage delayed and preserve Redis alerts when resolving an incident if another active incident remains', async () => {
    const incidenteId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();
    const adminId = new Types.ObjectId();
    const mockIncidenteSave = jest.fn().mockResolvedValue(true);
    const mockViajeSave = jest.fn().mockResolvedValue(true);
    const viajeDoc = {
      _id: viajeId,
      codigo: 'V-2026-014',
      estado: 'retrasado',
      save: mockViajeSave,
    };

    mockIncidenteModel.findById
      .mockReturnValueOnce({
        exec: jest.fn().mockResolvedValue({
          _id: incidenteId,
          viajeId,
          tipo: 'averia',
          gravedad: 'alta',
          codigoContenedor: '#CN-9823',
          estado: 'abierto',
          save: mockIncidenteSave,
        }),
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              lean: jest.fn().mockReturnValue({
                exec: jest.fn().mockResolvedValue({
                  _id: incidenteId,
                  estado: 'resuelto',
                }),
              }),
            }),
          }),
        }),
      });

    mockIncidenteModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(1),
    });

    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue(viajeDoc),
    });

    await service.actualizarEstadoIncidente(
      String(incidenteId),
      { estado: 'resuelto' },
      String(adminId),
    );

    expect(viajeDoc.estado).toBe('retrasado');
    expect(mockViajeSave).not.toHaveBeenCalled();
    expect(mockRedisService.eliminarAlerta).not.toHaveBeenCalled();
  });

  it('should return populated incident by id and throw NotFoundException when missing or invalid', async () => {
    const incidenteId = new Types.ObjectId();

    await expect(service.obtenerIncidentePorId('not-an-id')).rejects.toThrow(
      NotFoundException,
    );

    mockIncidenteModel.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue({
                _id: incidenteId,
                tipo: 'averia',
                viajeId: { codigo: 'V-2026-014' },
                buqueId: { nombre: 'MSC Gülsün' },
                operadorId: { nombre: 'Operador 1' },
              }),
            }),
          }),
        }),
      }),
    });

    const detail = await service.obtenerIncidentePorId(String(incidenteId));
    expect(detail._id).toEqual(incidenteId);
    expect(detail.tipo).toBe('averia');
  });

  it('should delete incident, clear Redis alert when no other open incidents remain, log audit, and invalidate KPI', async () => {
    const incidenteId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();
    const adminId = new Types.ObjectId();

    mockIncidenteModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: incidenteId,
          viajeId,
          tipo: 'averia',
          gravedad: 'alta',
          estado: 'abierto',
        }),
      }),
    });
    mockIncidenteModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: incidenteId }),
    });
    mockIncidenteModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(0),
    });
    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: viajeId,
        codigo: 'V-2026-014',
        estado: 'retrasado',
        save: jest.fn().mockResolvedValue(true),
      }),
    });

    const res = await service.eliminarIncidente(
      String(incidenteId),
      String(adminId),
    );

    expect(res).toEqual({ eliminado: true, id: String(incidenteId) });
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'viaje_retrasado:V-2026-014',
    );
    expect(mockRedisService.eliminarAlerta).toHaveBeenCalledWith(
      'incidente_averia:V-2026-014',
    );
    expect(mockRedisService.registrarAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'ELIMINAR_INCIDENTE',
        entidad: 'incidentes',
      }),
    );
    expect(mockAuditoriaLogModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'ELIMINAR_INCIDENTE',
        entidadId: String(incidenteId),
      }),
    );
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });

  it('should keep Redis alert when deleting incident if another open incident still exists on the same voyage', async () => {
    const incidenteId = new Types.ObjectId();
    const viajeId = new Types.ObjectId();
    const adminId = new Types.ObjectId();

    mockIncidenteModel.findById.mockReturnValue({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          _id: incidenteId,
          viajeId,
          tipo: 'clima',
          gravedad: 'media',
          estado: 'abierto',
        }),
      }),
    });
    mockIncidenteModel.findByIdAndDelete.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ _id: incidenteId }),
    });
    mockIncidenteModel.countDocuments.mockReturnValue({
      exec: jest.fn().mockResolvedValue(1),
    });
    mockViajeModel.findById.mockReturnValue({
      exec: jest.fn().mockResolvedValue({
        _id: viajeId,
        codigo: 'V-2026-014',
        estado: 'en_ruta',
      }),
    });

    await service.eliminarIncidente(String(incidenteId), String(adminId));

    expect(mockRedisService.eliminarAlerta).not.toHaveBeenCalled();
    expect(mockRedisService.invalidarKpiResumen).toHaveBeenCalled();
  });
});
