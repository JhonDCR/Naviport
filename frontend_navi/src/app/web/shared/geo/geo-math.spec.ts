import {
  dentroDeGeocerca, desenvolver, distanciaKm, desplazar, desvioKm, envolver, etaHoras, largoKm, posicionEn, recorridoDesdePosicion, resolverRuta, tramos,
} from './geo-math';
import { esFallaDeConexion, leerPunto, leerViaje, mmsiDesdeImo, viajesDemo } from './geo.service';
import { ApiError } from '../api/session-api';

const shanghai = { nombre: 'Puerto de Shanghai', lng: 121.97, lat: 30.62 };
const guayaquil = { nombre: 'Puerto de Guayaquil', lng: -79.88, lat: -2.25 };
const miami = { nombre: 'Port Miami', lng: -80.1, lat: 25.76 };

describe('geo-math', () => {
  it('envuelve longitudes al rango [-180, 180)', () => {
    expect(envolver(280.12)).toBeCloseTo(-79.88, 6);
    expect(envolver(-190)).toBeCloseTo(170, 6);
    expect(envolver(45)).toBe(45);
  });

  it('desenvuelve la ruta para que no salte de un borde al otro del mapa', () => {
    const ruta = desenvolver([[170, 0], [-170, 0], [-150, 0]]);
    expect(ruta.map(([lng]) => lng)).toEqual([170, 190, 210]);
  });

  it('usa la ruta transpacífica en ambos sentidos y sin cortes en el antimeridiano', () => {
    const ida = resolverRuta(shanghai, guayaquil);
    const vuelta = resolverRuta(guayaquil, shanghai);
    expect(ida.nombre).toContain('Transpacífica');
    expect(vuelta.puntos[0][0]).toBeCloseTo(ida.puntos.at(-1)![0], 6);
    for (let i = 1; i < ida.puntos.length; i++) expect(Math.abs(ida.puntos[i][0] - ida.puntos[i - 1][0])).toBeLessThan(180);
    expect(largoKm(ida.puntos)).toBeGreaterThan(15_000);
    expect(largoKm(ida.puntos)).toBeLessThan(20_000);
  });

  it('pasa por el Canal de Panamá entre Miami y Guayaquil', () => {
    const ruta = resolverRuta(miami, guayaquil);
    expect(ruta.nombre).toContain('Panamá');
    expect(ruta.puntos.some(([lng, lat]) => Math.abs(lng + 79.6) < 0.5 && Math.abs(lat - 9.2) < 0.5)).toBe(true);
  });

  it('cruza por el Canal de Panamá entre el Caribe y el Pacífico', () => {
    const ruta = resolverRuta({ nombre: 'Puerto Limón', lng: -83.03, lat: 9.99 }, { nombre: 'Puerto de Guayaquil', lng: -79.88, lat: -2.25 });
    expect(ruta.nombre).toContain('Canal');
    expect(ruta.puntos.some(([lng, lat]) => lng === -79.55 && lat === 8.9)).toBe(true);
  });

  it('cae en la ortodrómica para pares de puertos sin ruta de referencia', () => {
    const ruta = resolverRuta({ nombre: 'Callao', lng: -77.15, lat: -12.05 }, { nombre: 'Valparaíso', lng: -71.63, lat: -33.04 });
    expect(ruta.nombre).toContain('Ortodrómica');
    expect(ruta.puntos.length).toBeGreaterThan(10);
  });

  it('ubica el buque a lo largo de la ruta con su rumbo y separa estela y ruta proyectada', () => {
    const ruta = resolverRuta(miami, guayaquil).puntos;
    const total = largoKm(ruta);
    const salida = posicionEn(ruta, 0);
    expect(salida.coord[0]).toBeCloseTo(-80.1, 3);
    expect(salida.rumbo).toBeGreaterThan(90);
    expect(salida.rumbo).toBeLessThan(270);
    const mitad = tramos(ruta, total / 2);
    expect(largoKm(mitad.recorrido) + largoKm(mitad.proyectado)).toBeCloseTo(total, 0);
    expect(recorridoDesdePosicion(ruta, posicionEn(ruta, total / 2).coord)).toBeCloseTo(total / 2, -1);
  });

  it('detecta geocercas, desvíos y calcula la ETA en nudos', () => {
    expect(dentroDeGeocerca([-79.9, -2.3], [-79.91, -2.28], 30)).toBe(true);
    expect(dentroDeGeocerca([-79.9, -2.3], [-79.91, -2.28], 0)).toBe(false);
    const ruta = resolverRuta(miami, guayaquil).puntos;
    const { coord, rumbo } = posicionEn(ruta, 800);
    expect(desvioKm(ruta, coord)).toBeLessThan(1);
    expect(desvioKm(ruta, desplazar(coord, rumbo + 90, 85))).toBeGreaterThan(50);
    expect(etaHoras(1852, 10)).toBeCloseTo(100, 6);
    expect(etaHoras(100, 0)).toBeNull();
    expect(etaHoras(0, 0)).toBe(0);
  });
});

describe('GeoService: lectura de la API', () => {
  it('lee viajes poblados y estima el avance por la última posición', () => {
    const viaje = leerViaje({
      _id: 'v1', codigo: 'VJ-1', estado: 'en_ruta', velocidadNudos: 18,
      buqueId: { nombre: 'Navi Uno', imo: 'IMO 9812345', bandera: 'Ecuador' },
      origenId: { nombre: 'Puerto de Miami', ubicacion: { type: 'Point', coordinates: [-80.1, 25.76] } },
      destinoId: { nombre: 'Puerto de Guayaquil', ubicacion: { type: 'Point', coordinates: [-79.88, -2.25] } },
      ultimaPosicion: { type: 'Point', coordinates: [-79.55, 8.9] },
      resumenCarga: { contenedores: 12, toneladas: 200 },
    });
    expect(viaje).toMatchObject({ id: 'v1', buque: 'Navi Uno', mmsi: '735812345', velocidadNudos: 18, contenedores: 12, demo: false });
    expect(viaje!.avanceInicial).toBeGreaterThan(0.3);
    expect(viaje!.avanceInicial).toBeLessThan(0.7);
  });

  it('descarta viajes sin puertos ubicados y valida los puntos', () => {
    expect(leerViaje({ _id: 'x', origenId: 'a', destinoId: 'b' })).toBeNull();
    const puerto = { nombre: 'P', ubicacion: { type: 'Point', coordinates: [1, 2] } };
    expect(leerViaje({ _id: 'h', estado: 'finalizado', origenId: puerto, destinoId: { ...puerto, ubicacion: { type: 'Point', coordinates: [5, 6] } } })).toBeNull();
    expect(leerPunto({ id: '1', nombre: 'A', tipo: 'muelle', lat: 0, lng: 0 })).toBeNull();
    expect(leerPunto({ id: '1', nombre: 'A', tipo: 'alerta', lat: 1, lng: 2, radioKm: 40 })).toMatchObject({ tipo: 'alerta', radioKm: 40, codigo: null });
  });

  it('distingue fallas de conexión de errores de permisos', () => {
    expect(esFallaDeConexion(new TypeError('Failed to fetch'))).toBe(true);
    expect(esFallaDeConexion(new ApiError('Caído', 503))).toBe(true);
    expect(esFallaDeConexion(new ApiError('Prohibido', 403))).toBe(false);
  });

  it('ofrece una flota de demostración con las rutas Shanghái, Miami y Guayaquil', () => {
    const demo = viajesDemo();
    expect(demo.map(viaje => `${viaje.origen}-${viaje.destino}`)).toEqual(expect.arrayContaining(['Shanghái-Guayaquil', 'Miami-Guayaquil']));
    expect(mmsiDesdeImo('9812345')).toBe('735812345');
  });

  it('el descarte por latitud no cambia el resultado de la geocerca (equivale a la distancia completa)', () => {
    const centro: [number, number] = [-79.91, -2.28];
    let semilla = 7;
    const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const punto: [number, number] = [centro[0] + (azar() - 0.5) * 6, centro[1] + (azar() - 0.5) * 6];
      for (const radio of [5, 30, 120, 300]) {
        expect(dentroDeGeocerca(punto, centro, radio)).toBe(distanciaKm(punto, centro) <= radio);
      }
    }
  });
});
