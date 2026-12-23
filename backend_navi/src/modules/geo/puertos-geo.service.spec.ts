import { Types } from 'mongoose';
import { RedisService } from '../../redis/redis.service';
import { PuertosGeoService } from './puertos-geo.service';

const lean = <T>(valor: T) => ({
  lean: () => ({ exec: () => Promise.resolve(valor) }),
});
const exec = () => ({ exec: () => Promise.resolve({}) });

describe('PuertosGeoService', () => {
  const puertos = {
    find: jest.fn(),
    updateOne: jest.fn(exec),
    exists: jest.fn(),
  };
  const puntos = {
    findOne: jest.fn(),
    create: jest.fn(),
    updateOne: jest.fn(exec),
  };
  const redis = { invalidarCacheGeo: jest.fn() };
  let service: PuertosGeoService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new PuertosGeoService(
      puertos as never,
      puntos as never,
      redis as unknown as RedisService,
    );
  });

  const guayaquil = {
    nombre: 'Puerto Marítimo de Guayaquil',
    codigo: 'ECGYE',
    ubicacion: {
      type: 'Point' as const,
      coordinates: [-79.9, -2.28] as [number, number],
    },
  };

  it('publica en el mapa un puerto con UN/LOCODE que aún no tiene punto', async () => {
    puntos.findOne.mockReturnValue(lean(null));
    await service.alGuardarPuerto(guayaquil);
    expect(puntos.create).toHaveBeenCalledWith(
      expect.objectContaining({
        codigo: 'ECGYE',
        tipo: 'puerto',
        ubicacion: guayaquil.ubicacion,
      }),
    );
    expect(redis.invalidarCacheGeo).toHaveBeenCalledWith('geo:puntos');
  });

  it('alinea la coordenada del punto existente y conserva su geocerca', async () => {
    puntos.findOne.mockReturnValue(
      lean({
        _id: new Types.ObjectId(),
        ubicacion: { coordinates: [-79.91, -2.28] },
        radioKm: 30,
      }),
    );
    await service.alGuardarPuerto(guayaquil);
    expect(puntos.create).not.toHaveBeenCalled();
    const [, cambios] = puntos.updateOne.mock.calls[0] as unknown as [
      unknown,
      { $set: Record<string, unknown> },
    ];
    expect(cambios.$set).toEqual({
      ubicacion: guayaquil.ubicacion,
      actualizadoPor: 'sistema',
    });
  });

  it('no hace nada si el puerto no tiene código o ya coincide', async () => {
    await service.alGuardarPuerto({ ...guayaquil, codigo: undefined });
    puntos.findOne.mockReturnValue(
      lean({ _id: 1, ubicacion: { coordinates: [-79.9, -2.28] } }),
    );
    await service.alGuardarPuerto(guayaquil);
    expect(puntos.create).not.toHaveBeenCalled();
    expect(puntos.updateOne).not.toHaveBeenCalled();
    expect(redis.invalidarCacheGeo).not.toHaveBeenCalled();
  });

  it('un fallo al sincronizar no rompe el guardado del puerto', async () => {
    puntos.findOne.mockImplementation(() => {
      throw new Error('mongo caído');
    });
    await expect(service.alGuardarPuerto(guayaquil)).resolves.toBeUndefined();
  });

  it('mover el punto en el geovisor actualiza el puerto enlazado', async () => {
    await service.alMoverPuntoDePuerto('ECGYE', [-79.95, -2.3]);
    expect(puertos.updateOne).toHaveBeenCalledWith(
      { codigo: 'ECGYE' },
      { $set: { ubicacion: { type: 'Point', coordinates: [-79.95, -2.3] } } },
      { runValidators: true },
    );
    await service.alMoverPuntoDePuerto(null, [0, 0]);
    expect(puertos.updateOne).toHaveBeenCalledTimes(1);
  });

  it('migra el UN/LOCODE de los puertos conocidos sin pisar códigos ya usados', async () => {
    puertos.find.mockReturnValue(
      lean([
        { _id: 'a', ciudad: 'Guayaquil' },
        { _id: 'b', ciudad: ' Miami ' },
        { _id: 'c', ciudad: 'Callao' },
      ]),
    );
    puertos.exists.mockImplementation((filtro: { codigo: string }) => ({
      exec: () =>
        Promise.resolve(filtro.codigo === 'USMIA' ? { _id: 'x' } : null),
    }));
    expect(await service.migrarCodigosConocidos()).toBe(1);
    expect(puertos.updateOne).toHaveBeenCalledWith(
      { _id: 'a', codigo: { $exists: false } },
      { $set: { codigo: 'ECGYE' } },
    );
  });
});
