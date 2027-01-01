import { seguir, SIN_SENAL_MS, type EntradaViaje } from './calculo-viaje';
import { ClimaService, estadoDelMar, muestrasDeRuta } from './clima.service';
import { PanoramaService, type ViajePanorama } from './panorama.service';
import { dentroDeGeocerca, distanciaKm, pasarPor, posicionEn, proyectar, rutaMaritima } from './ruta-maritima';
import { novedades } from './vigilancia.service';

const miami = { nombre: 'Puerto de Miami', lng: -80.17, lat: 25.77 };
const guayaquil = { nombre: 'Puerto de Guayaquil', lng: -79.9, lat: -2.28 };
const callao = { nombre: 'Callao', lng: -77.15, lat: -12.04 };
const limon = { nombre: 'Puerto Limón', lng: -83.03, lat: 9.99 };
const HORA = 3_600_000;

describe('ruta marítima', () => {
  it('usa la ruta de referencia y cruza por Panamá entre el Caribe y el Pacífico', () => {
    expect(rutaMaritima(miami, guayaquil)!.nombre).toContain('Panamá');
    const porCanal = rutaMaritima(limon, callao)!;
    expect(porCanal.nombre).toContain('Canal de Panamá');
    expect(porCanal.puntos.some(([lng, lat]) => Math.abs(lng + 79.6) < 0.5 && Math.abs(lat - 9) < 0.7)).toBe(true);
    expect(rutaMaritima(callao, callao)).toBeNull();
  });

  it('avanza sobre la ruta y devuelve los mismos kilómetros al proyectar', () => {
    const ruta = rutaMaritima(miami, guayaquil)!;
    const { coord } = posicionEn(ruta, ruta.km / 2);
    const vuelta = proyectar(ruta, coord);
    expect(vuelta.km).toBeCloseTo(ruta.km / 2, 0);
    expect(vuelta.separacionKm).toBeLessThan(1);
    const desviada = pasarPor(ruta, [coord[0] - 2, coord[1]]);
    expect(posicionEn(desviada.ruta, desviada.km).coord[0]).toBeCloseTo(coord[0] - 2, 3);
    expect(desviada.ruta.puntos.at(-1)).toEqual(ruta.puntos.at(-1));
    expect(distanciaKm([0, 0], [1, 0])).toBeCloseTo(111.2, 0);
  });

  it('reconoce una geocerca circular y una poligonal', () => {
    expect(dentroDeGeocerca([280.1, -2.28], { lng: -79.91, lat: -2.28, radioKm: 30 })).toBe(true);
    const zona = [[-81, -3], [-79, -3], [-79, -1], [-81, -1], [-81, -3]];
    expect(dentroDeGeocerca([-80, -2], { lng: 0, lat: 0, radioKm: 0, zona })).toBe(true);
    expect(dentroDeGeocerca([-82, -2], { lng: 0, lat: 0, radioKm: 0, zona })).toBe(false);
  });
});

describe('seguimiento de un viaje', () => {
  const ruta = rutaMaritima(miami, guayaquil)!;
  const ahora = Date.parse('2026-12-31T12:00:00Z');
  const base: EntradaViaje = {
    estado: 'en_ruta', ruta, salida: ahora - 48 * HORA, llegadaPrevista: ahora + 96 * HORA, llegadaReal: null, nudos: 15, reporte: null,
  };

  it('avanza desde el último reporte con la velocidad del viaje', () => {
    const reporte = { coord: posicionEn(ruta, 1000).coord, hora: ahora - 10 * HORA };
    const s = seguir({ ...base, reporte }, ahora);
    expect(s.origen).toBe('calculada');
    expect(s.recorridoKm).toBeCloseTo(1000 + 10 * 15 * 1.852, -1);
    expect(s.llegadaCalculada).toBeGreaterThan(ahora);
  });

  it('sin señal por días se queda en el último punto visto', () => {
    const reporte = { coord: posicionEn(ruta, 1000).coord, hora: ahora - SIN_SENAL_MS - HORA };
    const s = seguir({ ...base, reporte }, ahora);
    expect(s).toMatchObject({ sinSenal: true, origen: 'reportada' });
    expect(s.recorridoKm).toBeCloseTo(1000, 0);
  });

  it('usa el horario si nunca reportó y no lo da por llegado', () => {
    expect(seguir(base, ahora)).toMatchObject({ origen: 'horario' });
    expect(seguir({ ...base, llegadaPrevista: ahora - HORA }, ahora).avance).toBeLessThan(1);
  });

  it('clasifica la llegada contra lo previsto', () => {
    const reporte = { coord: posicionEn(ruta, 100).coord, hora: ahora };
    expect(seguir({ ...base, reporte, llegadaPrevista: ahora + 20 * HORA }, ahora).riesgo).toBe('tarde');
    expect(seguir({ ...base, reporte, llegadaPrevista: ahora + 900 * HORA }, ahora).riesgo).toBe('a_tiempo');
  });

  it('un viaje programado que no zarpó corre su llegada', () => {
    const s = seguir({ ...base, estado: 'programado' }, ahora);
    expect(s).toMatchObject({ origen: 'puerto', avance: 0, nudos: 0 });
    expect(s.llegadaCalculada! - ahora).toBeCloseTo((ruta.km / (15 * 1.852)) * HORA, -4);
  });
});

const consulta = (filas: unknown) => {
  const cadena: Record<string, unknown> = {};
  for (const paso of ['populate', 'sort', 'limit', 'select', 'lean']) cadena[paso] = () => cadena;
  cadena['exec'] = () => Promise.resolve(filas);
  return cadena;
};

describe('PanoramaService', () => {
  const ahora = Date.parse('2026-12-31T12:00:00Z');
  const puerto = (id: string, p: typeof miami, ciudad: string) => ({ _id: id, nombre: p.nombre, ciudad, pais: 'X', ubicacion: { type: 'Point', coordinates: [p.lng, p.lat] } });
  const [pMiami, pGye] = [puerto('m', miami, 'Miami'), puerto('g', guayaquil, 'Guayaquil')];
  const viaje = {
    _id: 'v1', codigo: 'VJ-1', estado: 'en_ruta', buqueId: { _id: 'b', nombre: 'Navi Uno' }, origenId: pMiami, destinoId: pGye, velocidadNudos: 15,
    fechas: { salida: new Date(ahora - 24 * HORA), llegadaEstimada: new Date(ahora + 96 * HORA) }, resumenCarga: { contenedores: 1, toneladas: 20 },
  };
  const redis = { obtenerCacheGeo: jest.fn(), guardarCacheGeo: jest.fn(), obtenerPosicionesBuques: jest.fn().mockResolvedValue([]) };

  function crear() {
    const viajes = { find: jest.fn((filtro: { estado: unknown }) => consulta(filtro.estado === 'finalizado' ? [] : [viaje, { ...viaje, _id: 'roto', destinoId: null }])) };
    const puertos = { find: () => consulta([pMiami, pGye]) };
    const cargas = { find: () => consulta([1, 2].map((n) => ({ viajeId: 'v1', codigoContenedor: `C${n}`, tipo: 'seco', pesoToneladas: 10, clienteId: { nombre: 'Ana' } }))) };
    const incidentes = { find: () => consulta([{ _id: 'i', viajeId: 'v1', tipo: 'clima', gravedad: 'alta', descripcion: 'Oleaje', fecha: new Date(ahora) }]) };
    const geo = { listarPuntos: () => Promise.resolve([]) };
    return new PanoramaService(viajes as never, puertos as never, cargas as never, incidentes as never, redis as never, geo as never);
  }

  it('reúne buque, carga, incidentes y la actividad de cada puerto, y descarta viajes sin puertos', async () => {
    const panorama = await crear().calcular(ahora);
    expect(panorama.viajes).toHaveLength(1);
    expect(panorama.viajes[0]).toMatchObject({
      estado: 'navegando', carga: { contenedores: 2, registradas: 2, clientes: ['Ana'] }, incidentes: [{ gravedad: 'alta' }], posicion: { origen: 'horario' },
    });
    expect(panorama.resumen).toMatchObject({ navegando: 1, conIncidentes: 1 });
    expect(panorama.puertos.find((p) => p.id === 'g')!.llegan).toHaveLength(1);
    expect(panorama.puertos.find((p) => p.id === 'm')!.llegan).toHaveLength(0);
  });

  it('ignora las posiciones simuladas y usa la reportada en vivo', async () => {
    redis.obtenerPosicionesBuques.mockResolvedValueOnce([{ viajeId: 'v1', lng: -74.2, lat: 20.3, actualizado: new Date(ahora).toISOString(), simulado: true }]);
    expect((await crear().calcular(ahora)).viajes[0].posicion.origen).toBe('horario');
    redis.obtenerPosicionesBuques.mockResolvedValueOnce([{ viajeId: 'v1', lng: -74.2, lat: 20.3, actualizado: new Date(ahora).toISOString() }]);
    expect((await crear().calcular(ahora)).viajes[0].posicion).toMatchObject({ origen: 'reportada', lng: -74.2, lat: 20.3 });
  });

  it('el pronóstico une olas y viento, y si el servicio falla el mapa sigue', async () => {
    const panorama = await crear().calcular(ahora);
    const clima = new ClimaService({ obtener: () => Promise.resolve(panorama) } as never, { obtenerCacheGeo: () => Promise.resolve(null), guardarCacheGeo: jest.fn() } as never, { get: () => undefined } as never);
    const pasos = muestrasDeRuta(panorama.viajes[0], ahora).length;
    const inicio = Math.floor(Date.now() / 3_600_000) * 3600;
    const time = Array.from({ length: 200 }, (_, i) => inicio + i * 3600);
    const serie = (variable: string, valor: number) => Array.from({ length: pasos }, () => ({ hourly: { time, [variable]: time.map(() => valor) } }));
    const pedir = jest.spyOn(global, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(
      String(url).includes('marine') ? serie('wave_height', 3) : serie('wind_speed_10m', 12)))));
    const resultado = await clima.obtener();
    expect(resultado.puntos).toHaveLength(pasos);
    expect(resultado.puntos[0]).toMatchObject({ viajeId: 'v1', olasM: 3, vientoNudos: 12, estado: 'agitado' });
    pedir.mockRejectedValue(new Error('sin red'));
    await expect(clima.obtener()).resolves.toMatchObject({ disponible: false, puntos: [] });
    pedir.mockRestore();
  });

  it('el estado del mar lo decide lo peor entre olas y viento', () => {
    expect([estadoDelMar(0.5, 5), estadoDelMar(0.5, 40), estadoDelMar(2.6, 5), estadoDelMar(1.5, 5)]).toEqual(['tranquilo', 'peligroso', 'agitado', 'moderado']);
  });

  it('la vigilancia solo avisa de lo que cambió', async () => {
    const [v] = (await crear().calcular(ahora)).viajes;
    const enPuerto: ViajePanorama = { ...v, geocercas: [{ id: 'p', nombre: 'Canal', tipo: 'control' }], posicion: { ...v.posicion, desvioKm: 300, fueraDeRuta: true } };
    expect(novedades(enPuerto, undefined).eventos).toEqual([]);
    const entra = novedades(enPuerto, { geocercas: {}, desviado: false });
    expect(entra.eventos.map((e) => e.tipo)).toEqual(['geocerca_entrada', 'desvio']);
    expect(novedades(enPuerto, entra.situacion).eventos).toEqual([]);
    expect(novedades(v, entra.situacion).eventos.map((e) => e.tipo)).toEqual(['geocerca_salida']);
  });
});
