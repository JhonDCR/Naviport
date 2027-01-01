import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { FlotaQueryDto, HistorialQueryDto } from './dto/geo.dto';
import { dentroDelEncuadre, filtrarFlota, leerEncuadre } from './flota-filtro';
import { HistorialPosicionesService, INTERVALO_MINIMO_MS } from './historial-posiciones.service';

describe('Flota por encuadre (bbox) y consulta incremental', () => {
  const flota = [
    { viajeId: 'pacifico', lng: -100, lat: 5, actualizado: '2026-12-21T10:00:00.000Z' },
    { viajeId: 'shanghai', lng: 122, lat: 31, actualizado: '2026-12-21T12:00:00.000Z' },
    { viajeId: 'fiyi', lng: 179.5, lat: -17, actualizado: '2026-12-21T12:30:00.000Z' },
    { viajeId: 'sin-coordenadas', actualizado: '2026-12-21T12:30:00.000Z' },
  ];

  it('deja solo los buques dentro del encuadre', () => {
    expect(filtrarFlota(flota, { bbox: '-120,-10,-60,30' }).map((p) => p.viajeId)).toEqual(['pacifico']);
  });

  it('acepta encuadres que cruzan el antimeridiano (oeste > este)', () => {
    const e = leerEncuadre('170,-30,-170,0');
    expect(dentroDelEncuadre(179.5, -17, e)).toBe(true);
    expect(dentroDelEncuadre(-175, -17, e)).toBe(true);
    expect(dentroDelEncuadre(0, -17, e)).toBe(false);
    expect(filtrarFlota(flota, { bbox: '170,-30,-170,0' }).map((p) => p.viajeId)).toEqual(['fiyi']);
  });

  it('con desde devuelve solo lo que cambió después', () => {
    expect(filtrarFlota(flota, { desde: '2026-12-21T11:00:00.000Z' }).map((p) => p.viajeId)).toEqual(['shanghai', 'fiyi', 'sin-coordenadas']);
    expect(filtrarFlota(flota, { bbox: '100,0,130,40', desde: '2026-12-21T12:10:00.000Z' })).toEqual([]);
  });

  it('rechaza rangos imposibles y valida la forma en el DTO', () => {
    expect(() => leerEncuadre('-200,0,10,10')).toThrow(BadRequestException);
    expect(() => leerEncuadre('0,40,10,10')).toThrow(BadRequestException);
    const errores = (q: object) => validateSync(plainToInstance(FlotaQueryDto, q)).map((e) => e.property);
    expect(errores({ bbox: '-120,-10,-60,30', desde: '2026-12-21T10:00:00Z' })).toEqual([]);
    expect(errores({ bbox: 'norte' })).toEqual(['bbox']);
    expect(errores({ desde: 'ayer' })).toEqual(['desde']);
    expect(validateSync(plainToInstance(HistorialQueryDto, { limite: '5000' })).map((e) => e.property)).toEqual(['limite']);
  });
});

describe('HistorialPosicionesService', () => {
  const filas: Array<Record<string, unknown>> = [];
  const posiciones = {
    create: jest.fn((doc: Record<string, unknown>) => {
      filas.push(doc);
      return Promise.resolve(doc);
    }),
    find: jest.fn(() => ({
      sort: () => ({ limit: (n: number) => ({ lean: () => ({ exec: () => Promise.resolve([...filas].reverse().slice(0, n)) }) }) }),
    })),
  };
  const viajes = { updateOne: jest.fn().mockResolvedValue({}) };
  let service: HistorialPosicionesService;
  const dto = { lat: -2.2, lng: -80.1, rumbo: 90, velocidadNudos: 15 };
  const idViaje = '6b299a5d7d81716e10fa2659';

  beforeEach(() => {
    filas.length = 0;
    jest.clearAllMocks();
    service = new HistorialPosicionesService(posiciones as never, viajes as never);
  });

  it('guarda como mucho un punto por minuto y viaje', async () => {
    const t0 = Date.UTC(2026, 11, 21, 12);
    expect(await service.registrar(idViaje, dto, t0)).toBe(true);
    expect(await service.registrar(idViaje, dto, t0 + 10_000)).toBe(false);
    expect(await service.registrar('otro-viaje', dto, t0 + 10_000)).toBe(true);
    expect(await service.registrar(idViaje, dto, t0 + INTERVALO_MINIMO_MS)).toBe(true);
    expect(posiciones.create).toHaveBeenCalledTimes(3);
    expect(posiciones.create).toHaveBeenCalledWith(expect.objectContaining({
      viajeId: idViaje, fuente: 'telemetria', ubicacion: { type: 'Point', coordinates: [-80.1, -2.2] },
    }));
  });

  it('persiste viajes.ultimaPosicion solo con telemetría real de un viaje existente', async () => {
    await service.registrar(idViaje, dto, 1);
    await service.registrar('demo-1', dto, 1);
    await service.registrar('6b299a5d7d81716e10fa2660', { ...dto, simulado: true }, 1);
    expect(viajes.updateOne).toHaveBeenCalledTimes(1);
    expect(viajes.updateOne).toHaveBeenCalledWith(
      { _id: idViaje },
      { $set: { ultimaPosicion: expect.objectContaining({ fuente: 'telemetria', coordinates: [-80.1, -2.2] }) } },
    );
    expect(posiciones.create).toHaveBeenLastCalledWith(expect.objectContaining({ fuente: 'simulador' }));
  });

  it('un fallo de Mongo no rompe la escritura y permite reintentar enseguida', async () => {
    posiciones.create.mockRejectedValueOnce(new Error('sin conexión'));
    expect(await service.registrar(idViaje, dto, 1)).toBe(false);
    expect(await service.registrar(idViaje, dto, 2)).toBe(true);
  });

  it('devuelve los puntos en orden cronológico con su estela GeoJSON', async () => {
    const t0 = Date.UTC(2026, 11, 21, 12);
    await service.registrar(idViaje, { ...dto, lng: -80 }, t0);
    await service.registrar(idViaje, { ...dto, lng: -81 }, t0 + INTERVALO_MINIMO_MS);
    const resultado = await service.historial(idViaje, { limite: 10 });
    expect(resultado.puntos.map((p) => p.lng)).toEqual([-80, -81]);
    expect(resultado.linea).toEqual({ type: 'LineString', coordinates: [[-80, -2.2], [-81, -2.2]] });
    expect(resultado.puntos[0].registradaEn).toBe(new Date(t0).toISOString());
  });

  it('sin al menos dos puntos no hay estela', async () => {
    expect((await service.historial(idViaje)).linea).toBeNull();
  });
});
