import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import { ScannerService } from './scanner.service';
import { Buque, Carga, Imagen, Puerto, Turno, Viaje } from '../../database/schemas';
import { RedisService } from '../../redis/redis.service';
import { RolUsuario } from '../../common/enums/rol.enum';

describe('ScannerService', () => {
  let service: ScannerService;

  const mockRedisService = {
    agregarAlerta: jest.fn(),
  };

  const mockImagenModel = {
    create: jest.fn(),
    find: jest.fn(),
    countDocuments: jest.fn(),
    aggregate: jest.fn(),
  };

  const mockCargaModel = {
    findOne: jest.fn(),
  };

  const mockTurnoModel = {
    findOneAndUpdate: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScannerService,
        { provide: getModelToken(Imagen.name), useValue: mockImagenModel },
        { provide: getModelToken(Carga.name), useValue: mockCargaModel },
        { provide: getModelToken(Viaje.name), useValue: {} },
        { provide: getModelToken(Puerto.name), useValue: {} },
        { provide: getModelToken(Buque.name), useValue: {} },
        { provide: getModelToken(Turno.name), useValue: mockTurnoModel },
        { provide: RedisService, useValue: mockRedisService },
      ],
    }).compile();

    service = module.get<ScannerService>(ScannerService);
  });

  it('returns only the latest inspection of each container', async () => {
    const revisados = [{ codigo: '#CN-1', fecha: new Date(), estadoSello: 'averia' }];
    mockImagenModel.aggregate.mockReturnValue({ exec: jest.fn().mockResolvedValue(revisados) });

    await expect(service.obtenerRevisados()).resolves.toEqual(revisados);
    const [orden, grupo] = mockImagenModel.aggregate.mock.calls[0][0];
    expect(orden).toEqual({ $sort: { createdAt: -1 } });
    expect(grupo.$group._id).toBe('$resultadoIA.codigoLeido');
  });

  it('rejects optical scans when the OCR result and manual code are both empty', async () => {
    await expect(
      service.procesarInspeccionOptica(
        { codigoContenedor: '' },
        undefined,
        undefined,
        {
          sub: new Types.ObjectId().toString(),
          correo: 'operador@naviport.com',
          rol: RolUsuario.OPERADOR,
          nombre: 'Javier Mendoza',
        },
      ),
    ).rejects.toThrow('El código del contenedor es obligatorio.');
    expect(mockCargaModel.findOne).not.toHaveBeenCalled();
  });

  it('rejects scans for containers that are not registered in the database', async () => {
    mockCargaModel.findOne.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue(null),
        }),
      }),
    });

    await expect(
      service.procesarInspeccionOptica({ codigoContenedor: '#UNKNOWN-001' }),
    ).rejects.toThrow('No existe el contenedor #UNKNOWN-001');
    expect(mockImagenModel.create).not.toHaveBeenCalled();
  });

  it('should process optical scan with photo, persist image and operadorId, and register alert in Redis when damage is detected', async () => {
    const operadorId = new Types.ObjectId();
    const imagenId = new Types.ObjectId();
    const mkdirSpy = jest.spyOn(fsPromises, 'mkdir').mockResolvedValue(undefined);
    const writeFileSpy = jest
      .spyOn(fsPromises, 'writeFile')
      .mockResolvedValue(undefined);

    mockCargaModel.findOne.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: new Types.ObjectId(),
            codigoContenedor: '#CN-9823',
            viajeId: {
              _id: new Types.ObjectId(),
              buqueId: { nombre: 'Maersk Horizon' },
            },
            historialEventos: [
              {
                estado: 'En tránsito marítimo',
                ubicacion: 'Océano Pacífico',
                fecha: new Date(),
              },
            ],
          }),
        }),
      }),
    });

    mockImagenModel.create.mockResolvedValue({
      _id: imagenId,
    });

    const res = await service.procesarInspeccionOptica(
      {
        codigoContenedor: '#CN-9823',
        dañosDetectados: true,
        estadoSello: 'sello_roto',
        confianza: 91,
      },
      'sello-roto.jpg',
      Buffer.from('fake-jpeg-bytes'),
      {
        sub: String(operadorId),
        correo: 'operador@naviport.com',
        rol: RolUsuario.OPERADOR,
        nombre: 'Javier Mendoza',
      },
      'image/jpeg',
    );

    expect(res.codigoLeido).toBe('#CN-9823');
    expect(res.confianza).toBe(91);
    expect(res.dañosDetectados).toBe(true);
    expect(res.estadoSello).toBe('sello_roto');
    expect(res.buqueNombre).toBe('Maersk Horizon');
    expect(res.imagenId).toBe(String(imagenId));
    expect(mkdirSpy).toHaveBeenCalled();
    expect(writeFileSpy).toHaveBeenCalled();
    expect(mockImagenModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        operadorId,
        buqueNombre: 'Maersk Horizon',
        rutaArchivo: expect.stringMatching(/^\/uploads\/scans\/\d+-sello-roto\.jpg$/) as unknown,
      }),
    );
    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'averia_detectada:#CN-9823',
    );
    mkdirSpy.mockRestore();
    writeFileSpy.mockRestore();
  });

  it('should NOT create an Imagen document or write files when file buffer is missing or empty', async () => {
    const mkdirSpy = jest.spyOn(fsPromises, 'mkdir').mockResolvedValue(undefined);
    const writeFileSpy = jest
      .spyOn(fsPromises, 'writeFile')
      .mockResolvedValue(undefined);

    mockCargaModel.findOne.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({
          exec: jest.fn().mockResolvedValue({
            _id: new Types.ObjectId(),
            codigoContenedor: '#CN-9823',
            viajeId: {
              _id: new Types.ObjectId(),
              buqueId: { nombre: 'Maersk Horizon' },
            },
            historialEventos: [],
          }),
        }),
      }),
    });

    mockImagenModel.create.mockResolvedValue({ _id: new Types.ObjectId() });

    const resWithoutFile = await service.procesarInspeccionOptica(
      { codigoContenedor: '#CN-9823', estadoSello: 'averia', confianza: 92 },
      undefined,
      undefined,
    );

    expect(resWithoutFile.imagenId).toBeNull();
    expect(mockRedisService.agregarAlerta).toHaveBeenCalledWith(
      'averia_detectada:#CN-9823',
    );

    const resWithEmptyBuffer = await service.procesarInspeccionOptica(
      { codigoContenedor: '#CN-9823', estadoSello: 'ok', confianza: 95 },
      'empty.jpg',
      Buffer.alloc(0),
    );

    expect(resWithEmptyBuffer.imagenId).toBeNull();
    expect(mkdirSpy).not.toHaveBeenCalled();
    expect(writeFileSpy).not.toHaveBeenCalled();
    // Sin foto la inspección también queda en el historial.
    expect(mockImagenModel.create).toHaveBeenCalledTimes(2);
    expect(mockImagenModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ rutaArchivo: null }),
    );
    mkdirSpy.mockRestore();
    writeFileSpy.mockRestore();
  });

  it('should nullify missing local /uploads/... paths in scan history while preserving existing ones', async () => {
    const existsSpy = jest
      .spyOn(fs, 'existsSync')
      .mockImplementation((targetPath) =>
        String(targetPath).includes('existing-scan.jpg'),
      );

    const mockRecords = [
      {
        _id: new Types.ObjectId(),
        entidadId: new Types.ObjectId(),
        tipoEntidad: 'carga',
        buqueNombre: 'Maersk Horizon',
        rutaArchivo: '/uploads/scans/seed-scan-missing.jpg',
        resultadoIA: {
          codigoLeido: '#CN-9823',
          dañosDetectados: false,
          confianza: 85,
          estadoSello: 'ok',
        },
        createdAt: new Date(),
      },
      {
        _id: new Types.ObjectId(),
        entidadId: new Types.ObjectId(),
        tipoEntidad: 'carga',
        buqueNombre: 'Maersk Horizon',
        rutaArchivo: '/uploads/scans/existing-scan.jpg',
        resultadoIA: {
          codigoLeido: '#CN-7741',
          dañosDetectados: false,
          confianza: 92,
          estadoSello: 'ok',
        },
        createdAt: new Date(),
      },
      {
        _id: new Types.ObjectId(),
        entidadId: new Types.ObjectId(),
        tipoEntidad: 'carga',
        buqueNombre: 'Maersk Horizon',
        rutaArchivo: null,
        resultadoIA: {
          codigoLeido: '#CN-5102',
          dañosDetectados: false,
          confianza: 90,
          estadoSello: 'ok',
        },
        createdAt: new Date(),
      },
    ];

    mockImagenModel.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({
              exec: jest.fn().mockResolvedValue(mockRecords),
            }),
          }),
        }),
      }),
    });

    const history = await service.obtenerHistorialEscaneos();
    expect(history[0].rutaArchivo).toBeNull();
    expect(history[1].rutaArchivo).toBe('/uploads/scans/existing-scan.jpg');
    expect(history[2].rutaArchivo).toBeNull();
    existsSpy.mockRestore();
  });
});
