import { ForbiddenException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Types } from 'mongoose';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { RedisService } from '../../redis/redis.service';
import { CalorQueryDto, CreateGeoPuntoDto, ListarEventosQueryDto } from './dto/geo.dto';
import { GeoEvento, GeoPunto } from './geo.schemas';
import { agruparCalor, GeoService, vistaPunto } from './geo.service';
import { HistorialPosicionesService } from './historial-posiciones.service';
import { PuertosGeoService } from './puertos-geo.service';

const lean = <T>(value: T) => ({ lean: () => ({ exec: () => Promise.resolve(value) }) });

describe('GeoService', () => {
  const admin: JwtPayload = { sub: 'admin-1', correo: 'a@n.com', rol: RolUsuario.ADMIN, nombre: 'Admin' };
  const gerente: JwtPayload = { sub: 'ger-1', correo: 'g@n.com', rol: RolUsuario.GERENTE, nombre: 'Gerente' };
  const puntos = {
    init: jest.fn(), estimatedDocumentCount: jest.fn().mockResolvedValue(1), insertMany: jest.fn(),
    find: jest.fn(), findById: jest.fn(), findByIdAndUpdate: jest.fn(), deleteOne: jest.fn(), create: jest.fn(),
  };
  const eventos = { init: jest.fn(), create: jest.fn().mockResolvedValue({ toObject: () => ({}) }), find: jest.fn(), aggregate: jest.fn() };
  const redis = {
    obtenerCacheGeo: jest.fn(), guardarCacheGeo: jest.fn(), invalidarCacheGeo: jest.fn(), registrarAuditoria: jest.fn(),
    guardarPosicionBuque: jest.fn(), obtenerPosicionesBuques: jest.fn(), limpiarPosicionesBuques: jest.fn(),
  };
  const historial = { registrar: jest.fn().mockResolvedValue(true), historial: jest.fn() };
  const puertosGeo = { sincronizarTodos: jest.fn().mockResolvedValue(0), alMoverPuntoDePuerto: jest.fn(), alGuardarPuerto: jest.fn() };
  let service: GeoService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        GeoService,
        { provide: getModelToken(GeoPunto.name), useValue: puntos },
        { provide: getModelToken(GeoEvento.name), useValue: eventos },
        { provide: RedisService, useValue: redis },
        { provide: PuertosGeoService, useValue: puertosGeo },
        { provide: HistorialPosicionesService, useValue: historial },
      ],
    }).compile();
    service = module.get(GeoService);
  });

  it('crea los puntos iniciales solo cuando la colección está vacía', async () => {
    puntos.estimatedDocumentCount.mockResolvedValueOnce(0);
    await service.onModuleInit();
    expect(puntos.insertMany).toHaveBeenCalledTimes(1);
    puntos.estimatedDocumentCount.mockResolvedValueOnce(4);
    await service.onModuleInit();
    expect(puntos.insertMany).toHaveBeenCalledTimes(1);
  });

  it('sirve los puntos desde la caché de Redis cuando existe', async () => {
    redis.obtenerCacheGeo.mockResolvedValueOnce([{ id: 'x' }]);
    await expect(service.listarPuntos()).resolves.toEqual([{ id: 'x' }]);
    expect(puntos.find).not.toHaveBeenCalled();
  });

  it('lee Mongo, guarda la caché y devuelve lat/lng separados', async () => {
    const _id = new Types.ObjectId();
    redis.obtenerCacheGeo.mockResolvedValueOnce(null);
    puntos.find.mockReturnValue({ sort: () => lean([{ _id, nombre: 'Guayaquil', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-79.9, -2.2] }, radioKm: 30 }]) });
    const [punto] = await service.listarPuntos();
    expect(punto).toMatchObject({ id: String(_id), lat: -2.2, lng: -79.9, radioKm: 30, codigo: null });
    expect(redis.guardarCacheGeo).toHaveBeenCalledWith('geo:puntos', [punto]);
  });

  it('impide a Gerencia crear puertos o waypoints', async () => {
    await expect(service.crearPunto({ nombre: 'Nuevo', tipo: 'puerto', lat: 0, lng: 0 }, gerente)).rejects.toBeInstanceOf(ForbiddenException);
    expect(puntos.create).not.toHaveBeenCalled();
  });

  it('crea una alerta de Gerencia, invalida la caché y registra la auditoría', async () => {
    const _id = new Types.ObjectId();
    puntos.create.mockResolvedValue({ toObject: () => ({ _id, nombre: 'Tormenta', tipo: 'alerta', ubicacion: { type: 'Point', coordinates: [-85, 5] }, radioKm: 120 }) });
    const punto = await service.crearPunto({ nombre: 'Tormenta', tipo: 'alerta', lat: 5, lng: -85, radioKm: 120 }, gerente);
    expect(punto.tipo).toBe('alerta');
    expect(redis.invalidarCacheGeo).toHaveBeenCalledWith('geo:puntos');
    expect(eventos.create).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'punto_creado', puntoId: String(_id) }));
    expect(redis.registrarAuditoria).toHaveBeenCalledWith(expect.objectContaining({ entidad: 'geo_puntos', usuarioId: 'ger-1' }));
  });

  it('mueve un punto conservando la coordenada no enviada', async () => {
    const _id = new Types.ObjectId();
    puntos.findById.mockReturnValue(lean({ _id, nombre: 'WP', tipo: 'waypoint', ubicacion: { type: 'Point', coordinates: [-80, 3] } }));
    puntos.findByIdAndUpdate.mockReturnValue(lean({ _id, nombre: 'WP', tipo: 'waypoint', ubicacion: { type: 'Point', coordinates: [-80, 4] } }));
    await service.actualizarPunto(String(_id), { lat: 4 }, admin);
    expect(puntos.findByIdAndUpdate).toHaveBeenCalledWith(String(_id), expect.objectContaining({ ubicacion: { type: 'Point', coordinates: [-80, 4] } }), expect.anything());
  });

  it('al mover un punto de tipo puerto lleva la coordenada al puerto enlazado por UN/LOCODE', async () => {
    const _id = new Types.ObjectId();
    puntos.findById.mockReturnValue(lean({ _id, nombre: 'GYE', codigo: 'ECGYE', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-79.9, -2.28] } }));
    puntos.findByIdAndUpdate.mockReturnValue(lean({ _id, nombre: 'GYE', codigo: 'ECGYE', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-79.91, -2.28] } }));
    await service.actualizarPunto(String(_id), { lng: -79.91 }, admin);
    expect(puertosGeo.alMoverPuntoDePuerto).toHaveBeenCalledWith('ECGYE', [-79.91, -2.28]);
  });

  it('no toca puertos si solo cambian las notas', async () => {
    puertosGeo.alMoverPuntoDePuerto.mockClear();
    const _id = new Types.ObjectId();
    const doc = { _id, nombre: 'GYE', codigo: 'ECGYE', tipo: 'puerto', ubicacion: { type: 'Point', coordinates: [-79.9, -2.28] } };
    puntos.findById.mockReturnValue(lean(doc));
    puntos.findByIdAndUpdate.mockReturnValue(lean(doc));
    await service.actualizarPunto(String(_id), { notas: 'Muelle 3' }, admin);
    expect(puertosGeo.alMoverPuntoDePuerto).not.toHaveBeenCalled();
  });

  it('guarda la posición en vivo en Redis con la fecha de actualización', async () => {
    const posicion = await service.guardarPosicion('demo-1', { lat: 1, lng: 2, rumbo: 90, velocidadNudos: 18 });
    expect(redis.guardarPosicionBuque).toHaveBeenCalledWith('demo-1', expect.objectContaining({ viajeId: 'demo-1', rumbo: 90 }));
    expect(historial.registrar).toHaveBeenCalledWith('demo-1', expect.objectContaining({ lat: 1, lng: 2 }));
    expect(typeof posicion['actualizado']).toBe('string');
  });

  it('valida UN/LOCODE y rangos de coordenadas', () => {
    const errores = (body: object) => validateSync(plainToInstance(CreateGeoPuntoDto, body)).map(error => error.property);
    expect(errores({ nombre: 'Guayaquil', tipo: 'puerto', lat: -2.2, lng: -79.9, codigo: 'ECGYE', radioKm: 30 })).toEqual([]);
    expect(errores({ nombre: 'X', tipo: 'muelle', lat: 95, lng: -200, codigo: 'gye', radioKm: 900 }))
      .toEqual(expect.arrayContaining(['nombre', 'tipo', 'lat', 'lng', 'codigo', 'radioKm']));
  });

  it('expone el punto con id de texto y valores nulos explícitos', () => {
    const _id = new Types.ObjectId();
    expect(vistaPunto({ _id, nombre: 'C', tipo: 'control', ubicacion: { type: 'Point', coordinates: [1, 2] }, radioKm: 0, creadoPor: 's' }))
      .toEqual({ id: String(_id), nombre: 'C', codigo: null, tipo: 'control', lat: 2, lng: 1, radioKm: 0, notas: null, actualizado: null });
  });

  it('filtra la auditoría por tipos, viaje y fecha', async () => {
    const limit = jest.fn().mockReturnValue(lean([]));
    eventos.find.mockReturnValue({ sort: () => ({ limit }) });
    await service.listarEventos({ tipos: 'desvio,geocerca_entrada', viajeId: 'v1', desde: '2026-12-01T00:00:00.000Z', limite: 500 });
    expect(eventos.find).toHaveBeenCalledWith({
      tipo: { $in: ['desvio', 'geocerca_entrada'] }, viajeId: 'v1', createdAt: { $gte: new Date('2026-12-01T00:00:00.000Z') },
    });
    expect(limit).toHaveBeenCalledWith(200);
  });

  it('valida los filtros de eventos y la ventana del mapa de calor', () => {
    const errores = (tipo: new () => object, query: object) => validateSync(plainToInstance(tipo, query)).map(error => error.property);
    expect(errores(ListarEventosQueryDto, { tipos: 'desvio,geocerca_salida', limite: '40' })).toEqual([]);
    expect(errores(ListarEventosQueryDto, { tipos: 'desvio,$where', limite: '0', desde: 'ayer' })).toEqual(['limite', 'tipos', 'desde']);
    expect(errores(CalorQueryDto, { dias: '7' })).toEqual([]);
    expect(errores(CalorQueryDto, { dias: '15' })).toEqual(['dias']);
  });

  it('agrupa el calor por celda y pondera los desvíos', () => {
    expect(agruparCalor([
      { _id: { lat: 9.1, lng: -79.7, tipo: 'desvio' }, total: 2 },
      { _id: { lat: 9.1, lng: -79.7, tipo: 'geocerca_entrada' }, total: 1 },
      { _id: { lat: -2.3, lng: -79.9, tipo: 'geocerca_salida' }, total: 4 },
    ])).toEqual({ eventos: [{ lat: 9.1, lng: -79.7, peso: 8 }, { lat: -2.3, lng: -79.9, peso: 4 }], total: 7 });
  });

  it('usa la caché del calor y suma la flota de Redis', async () => {
    redis.obtenerCacheGeo.mockResolvedValueOnce({ eventos: [{ lat: 1, lng: 2, peso: 3 }], total: 1 });
    redis.obtenerPosicionesBuques.mockResolvedValueOnce([{ viajeId: 'a', lat: 5, lng: 6 }, { viajeId: 'b' }]);
    const calor = await service.calor(7);
    expect(eventos.aggregate).not.toHaveBeenCalled();
    expect(calor).toMatchObject({ dias: 7, totalEventos: 1, eventos: [{ lat: 1, lng: 2, peso: 3 }], flota: [{ lat: 5, lng: 6, peso: 1 }] });
  });

  it('agrega en Mongo sin caché y la guarda 2 minutos; un evento nuevo la invalida', async () => {
    redis.obtenerCacheGeo.mockResolvedValueOnce(null);
    redis.obtenerPosicionesBuques.mockResolvedValueOnce([]);
    eventos.aggregate.mockReturnValueOnce({ exec: () => Promise.resolve([{ _id: { lat: 0, lng: 0, tipo: 'desvio' }, total: 1 }]) });
    await service.calor(30);
    expect(redis.guardarCacheGeo).toHaveBeenCalledWith('geo:calor:30', { eventos: [{ lat: 0, lng: 0, peso: 3 }], total: 1 }, 120);
    await service.registrarEvento({ tipo: 'desvio', lat: 0, lng: 0 }, gerente);
    expect(redis.invalidarCacheGeo).toHaveBeenCalledWith('geo:calor:1', 'geo:calor:7', 'geo:calor:30', 'geo:calor:90');
  });

  it('valida la imagen de referencia y la zona poligonal', () => {
    const errores = (body: object) => validateSync(plainToInstance(CreateGeoPuntoDto, body)).map(error => error.property);
    const base = { nombre: 'Zona', tipo: 'alerta', lat: -2, lng: -80 };
    const triangulo = [[-80, -3], [-79, -3], [-79.5, -2], [-80, -3]];
    expect(errores({ ...base, imagen: 'faro', zona: triangulo })).toEqual([]);
    expect(errores({ ...base, zona: null })).toEqual([]);
    expect(errores({ ...base, imagen: 'https://externa.com/a.png' })).toEqual(['imagen']);
    expect(errores({ ...base, zona: [[-80, -3], [-79, -3], [-79.5, -2], [-81, -3]] })).toEqual(['zona']);
    expect(errores({ ...base, zona: [[-80, -3], [-79, 95], [-79.5, -2], [-80, -3]] })).toEqual(['zona']);
  });

  it('guarda la zona como Polygon GeoJSON y la expone como anillo', async () => {
    const _id = new Types.ObjectId();
    const anillo = [[-80, -3], [-79, -3], [-79.5, -2], [-80, -3]];
    puntos.create.mockImplementation((doc: object) => Promise.resolve({ toObject: () => ({ _id, ...doc }) }));
    const punto = await service.crearPunto({ nombre: 'Zona', tipo: 'alerta', lat: -2.7, lng: -79.5, imagen: 'tormenta', zona: anillo }, gerente);
    expect(puntos.create).toHaveBeenCalledWith(expect.objectContaining({ imagen: 'tormenta', zona: { type: 'Polygon', coordinates: [anillo] } }));
    expect(punto).toMatchObject({ imagen: 'tormenta', zona: anillo });
  });

  it('quita la zona con null y conserva los puntos antiguos sin campos nuevos', async () => {
    const _id = new Types.ObjectId();
    puntos.findById.mockReturnValue(lean({ _id, nombre: 'A', tipo: 'alerta', ubicacion: { type: 'Point', coordinates: [-80, 3] } }));
    puntos.findByIdAndUpdate.mockReturnValue(lean({ _id, nombre: 'A', tipo: 'alerta', ubicacion: { type: 'Point', coordinates: [-80, 3] } }));
    const punto = await service.actualizarPunto(String(_id), { zona: null }, gerente);
    expect(puntos.findByIdAndUpdate).toHaveBeenCalledWith(String(_id), expect.objectContaining({ zona: undefined }), expect.anything());
    expect(punto).not.toHaveProperty('zona');
    expect(punto).not.toHaveProperty('imagen');
  });
});
