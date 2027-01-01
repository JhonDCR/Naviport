import { TestBed } from '@angular/core/testing';
import { ApiError, SessionApi } from '../api/session-api';
import { GeoAvisos } from './geo-avisos';
import { GeoCapaPuntos } from './geo-capa-puntos';
import { cerrarAnillo, normalizarAnillo, problemaPoligono } from './geo-dibujo';
import { GeoEdicion, validarPunto } from './geo-edicion';
import { GeoEstado } from './geo-estado';
import { choca, GeoEtiquetas } from './geo-etiquetas';
import { agrupar } from './geo-grupos';
import { GeoLienzo } from './geo-lienzo';
import { alMismoMundo } from './geo-math';
import { largoDe } from './geo-medicion';
import { GeoPanel } from './geo-panel';
import { GeoPlanificador } from './geo-planificador';
import { AHORA, DIA, proveerEstado, puertoDePrueba, puntoDePrueba, viajeDePrueba } from './geo-pruebas';
import { GeoRegistro } from './geo-registro';
import { motivosDe, situacionEn } from './geo-situacion';
import { cuandoTexto, duracion } from './geo-textos';
import { GeoTiempo } from './geo-tiempo';
import { GeoTrazo, type ZonaTrazada } from './geo-trazo';
import type { BorradorPunto, Coordenada } from './geo.models';
import { GeoService, leerPunto, leerViaje } from './geo.service';

describe('dónde está un buque en cada momento', () => {
  const viaje = viajeDePrueba();

  it('reparte hacia atrás lo recorrido y hacia adelante lo que falta', () => {
    expect(situacionEn(viaje, AHORA - 3 * DIA, AHORA)).toMatchObject({ fase: 'en_origen', km: 0 });
    expect(situacionEn(viaje, AHORA - DIA, AHORA).km).toBeCloseTo(278, 0);
    expect(situacionEn(viaje, AHORA + DIA, AHORA).km).toBeCloseTo(834, 0);
    expect(situacionEn(viaje, AHORA + 9 * DIA, AHORA)).toMatchObject({ fase: 'en_destino', avance: 1 });
  });

  it('ahora usa la posición recibida, no su proyección', () => {
    const reportado = viajeDePrueba({ posicion: { ...viaje.posicion, coord: [-81, 5] } });
    expect(situacionEn(reportado, AHORA, AHORA).coord).toEqual([-81, 5]);
  });

  it('un viaje programado espera en el puerto y uno terminado ya no se mueve', () => {
    const programado = viajeDePrueba({ estado: 'programado', salida: AHORA + DIA, recorridoKm: 0 });
    expect(situacionEn(programado, AHORA + DIA / 2, AHORA).fase).toBe('en_origen');
    expect(situacionEn(programado, AHORA + 1.5 * DIA, AHORA).fase).toBe('navegando');
    const terminado = viajeDePrueba({ estado: 'terminado', llegadaReal: AHORA - DIA });
    expect(situacionEn(terminado, AHORA - 1.5 * DIA, AHORA).fase).toBe('navegando');
    expect(situacionEn(terminado, AHORA, AHORA).fase).toBe('en_destino');
  });
});

describe('por qué hay que revisar un buque', () => {
  it('no inventa motivos si todo va bien', () => {
    expect(motivosDe(viajeDePrueba(), [], AHORA)).toEqual([]);
  });

  it('ordena lo grave primero y solo mira el mar de ese buque', () => {
    const viaje = viajeDePrueba({
      riesgo: 'tarde', diferenciaHoras: 30, incidentes: [{ id: 'i', tipo: 'averia', gravedad: 'alta', descripcion: '', fecha: null }],
      posicion: { ...viajeDePrueba().posicion, sinSenal: true, reportada: AHORA - 3 * DIA },
    });
    const clima = (viajeId: string, olasM: number) => ({ viajeId, coord: [-80, 7] as Coordenada, hora: AHORA + DIA, olasM, vientoNudos: 20, estado: 'agitado' as const });
    const motivos = motivosDe(viaje, [clima('otro', 9), clima('viaje-1', 3)], AHORA);
    expect(motivos.map(motivo => motivo.nivel)).toEqual(['alta', 'alta', 'media', 'media']);
    const texto = motivos.map(motivo => motivo.texto).join('|');
    expect(texto).toContain('avería');
    expect(texto).toContain('desde hace 3 d');
    expect(texto).toContain('3 m');
    expect(texto).not.toContain('9 m');
  });
});

describe('panel, línea de tiempo y planificador', () => {
  function crear(modo: 'admin' | 'gerente' = 'gerente') {
    TestBed.configureTestingModule({ providers: [...proveerEstado(modo), GeoLienzo, GeoTiempo, GeoPanel, GeoPlanificador] });
    const estado = TestBed.inject(GeoEstado);
    estado.ahora.set(AHORA);
    estado.viajes.set([
      viajeDePrueba(), viajeDePrueba({ id: 'b', codigo: 'V-002', buque: { ...viajeDePrueba().buque, nombre: 'Boreal' }, estado: 'retrasado', riesgo: 'tarde', diferenciaHoras: 40 }),
      viajeDePrueba({ id: 'c', codigo: 'V-003', estado: 'terminado' }),
    ]);
    return { estado, panel: TestBed.inject(GeoPanel), tiempo: TestBed.inject(GeoTiempo), plan: TestBed.inject(GeoPlanificador) };
  }

  it('muestra primero lo que hay que revisar y el mapa sigue al filtro', () => {
    const { panel } = crear();
    expect(panel.buques().map(({ viaje }) => viaje.id)).toEqual(['b', 'viaje-1']);
    expect(panel.visibles()).toBeNull();
    panel.filtro.set('revisar');
    expect([...panel.visibles()!]).toEqual(['b']);
    panel.limpiar();
    panel.busqueda.set('  bóreal ');
    expect(panel.buques()).toHaveLength(1);
  });

  it('la barra vuelve a «ahora» al soltarla cerca y no sale de sus límites', () => {
    const { tiempo } = crear();
    expect(tiempo.enVivo()).toBe(true);
    tiempo.ir(AHORA + DIA);
    expect(tiempo.texto()).not.toBe('Ahora');
    expect(tiempo.distancia()).toBe('en 1 d');
    tiempo.ir(AHORA + 60_000);
    expect(tiempo.enVivo()).toBe(true);
    tiempo.ir(AHORA + 900 * DIA);
    expect(tiempo.momento()).toBe(tiempo.fin());
  });

  it('calcula distancia y tiempo entre dos puertos', () => {
    const { estado, plan } = crear();
    estado.puertos.set([puertoDePrueba({ lng: -79.9, lat: -2.28 }), puertoDePrueba({ id: 'callao', ciudad: 'Callao', lng: -77.15, lat: -12.04 })]);
    plan.abrir('sur');
    plan.hasta.set('callao');
    plan.nudos.set(10);
    const lento = plan.resultado()!;
    expect(lento.km).toBeGreaterThan(1000);
    plan.nudos.set(20);
    expect(plan.resultado()!.horas).toBeCloseTo(lento.horas / 2, 5);
    plan.invertir();
    expect(plan.desde()).toBe('callao');
  });

  it('la zona de un puerto se edita desde el puerto y no se repite en la lista', () => {
    const { estado } = crear('admin');
    estado.puertos.set([puertoDePrueba()]);
    estado.puntos.set([puntoDePrueba({ id: 'z', tipo: 'puerto', codigo: 'ECGYE' }), puntoDePrueba()]);
    expect(estado.zonaDePuerto().get('sur')?.id).toBe('z');
    expect(estado.zonas().map(({ id }) => id)).toEqual(['punto-1']);
  });
});

describe('zonas', () => {
  const api = { crearPunto: vi.fn(), eventos: vi.fn(async () => []) };
  const valida: BorradorPunto = { nombre: 'Guayaquil', codigo: 'ECGYE', tipo: 'puerto', lat: -2.2, lng: -79.9, radioKm: 25, notas: '', imagen: null, zona: null };
  function crear(modo: 'admin' | 'gerente') {
    TestBed.configureTestingModule({
      providers: [...proveerEstado(modo), GeoLienzo, GeoEtiquetas, GeoAvisos, GeoCapaPuntos, GeoRegistro, GeoEdicion, GeoTrazo, { provide: GeoService, useValue: api }],
    });
    return { edicion: TestBed.inject(GeoEdicion), estado: TestBed.inject(GeoEstado), trazo: TestBed.inject(GeoTrazo) };
  }
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [{ nombre: ' a ' }, 'nombre'], [{ codigo: 'E1' }, 'UN/LOCODE'], [{ lat: 91 }, 'latitud'], [{ lat: Number.NaN }, 'latitud'], [{ lng: -181 }, 'longitud'], [{ radioKm: 501 }, 'radio'],
  ])('explica qué corregir: %o', (cambio, texto) => {
    expect(validarPunto(valida)).toBe('');
    expect(validarPunto({ ...valida, ...cambio })).toContain(texto);
  });

  it('Gerencia no edita un puerto', () => {
    const { edicion } = crear('gerente');
    edicion.editar(puntoDePrueba({ tipo: 'puerto' }));
    expect(edicion.borrador()).toBeNull();
    edicion.editar(puntoDePrueba());
    expect(edicion.borrador()?.id).toBe('punto-1');
  });

  it('un contorno cerrado se convierte en zona y uno que cruza los 180° se rechaza', () => {
    const { edicion, trazo } = crear('admin');
    let trazada: ZonaTrazada | undefined;
    trazo.alTerminar = zona => { trazada = zona; };
    trazo.elegir('contorno');
    trazo.vertices.set([[-80, 0], [-79, 0], [-79, 1]]);
    trazo.cerrar();
    expect(edicion.nueva(trazada!)).toBe('');
    expect(edicion.borrador()?.zona).toHaveLength(4);
    expect(edicion.nueva({ anillo: [[175, 0], [185, 0], [180, 5], [175, 0]] })).toContain('180°');
  });

  it('limita el radio a 500 km y, si guardar falla, conserva lo escrito', async () => {
    const { edicion, estado } = crear('admin');
    edicion.nueva({ centro: [280, 0], radioKm: 900 });
    expect(edicion.borrador()).toMatchObject({ tipo: 'alerta', radioKm: 500, lng: -80 });
    edicion.cambiar('nombre', 'Zona nueva');
    api.crearPunto.mockRejectedValueOnce(new Error('sin red'));
    await edicion.guardar(() => undefined);
    expect(edicion.error()).toContain('No pudimos guardar');
    expect(edicion.borrador()?.nombre).toBe('Zona nueva');
    api.crearPunto.mockResolvedValueOnce(puntoDePrueba({ id: 'nuevo' }));
    await edicion.guardar(() => undefined);
    expect(estado.puntos()).toHaveLength(1);
    expect(edicion.borrador()).toBeNull();
  });

  it('avisa de contornos que no sirven', () => {
    expect(problemaPoligono([[0, 0], [1, 1]])).toContain('3 esquinas');
    expect(problemaPoligono([[0, 0], [2, 2], [2, 0], [0, 2]])).toContain('cruzan');
    expect(normalizarAnillo(cerrarAnillo([[280, 0], [281, 0], [281, 1]]))![0]).toEqual([-80, 0]);
  });
});

describe('buques encimados y fechas', () => {
  it('junta solo los que se tapan y respeta el orden', () => {
    expect(agrupar([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 50, y: 0 }, { id: 'c', x: 5, y: 5 }], 20)).toEqual([['a', 'c'], ['b']]);
  });

  it('dice hoy, mañana o el día', () => {
    expect([cuandoTexto(AHORA, AHORA), cuandoTexto(AHORA + DIA, AHORA)]).toEqual(['hoy', 'mañana']);
    expect(cuandoTexto(AHORA + 3 * DIA, AHORA)).toMatch(/^el /);
  });
});

describe('lectura de la API y cálculos', () => {
  const dato = {
    id: 'v1', codigo: 'VJ-1', estado: 'navegando', salida: new Date(AHORA).toISOString(), llegadaPrevista: new Date(AHORA + DIA).toISOString(),
    origen: { ciudad: 'Shanghai' }, destino: { ciudad: 'Guayaquil' }, ruta: { nombre: 'x', km: 10, puntos: [[122, 30], [180, 12], [280, -2]] },
    posicion: { lng: -110, lat: 8, rumbo: 90, origen: 'reportada' }, carga: { contenedores: 3 },
  };

  it('lleva la ruta y el buque a la misma vuelta del mundo', () => {
    const viaje = leerViaje(dato)!;
    expect(viaje.ruta[0][0]).toBe(-238);
    expect(viaje.posicion.coord[0]).toBe(-110);
    expect(viaje.carga.contenedores).toBe(3);
    expect(alMismoMundo([[-80, 0], [-77, -12]])[0][0]).toBe(-80);
  });

  it('descarta viajes sin ruta y puntos no válidos', () => {
    expect(leerViaje({ ...dato, ruta: { puntos: [] } })).toBeNull();
    expect(leerPunto({ id: '1', nombre: 'A', tipo: 'muelle', lat: 0, lng: 0 })).toBeNull();
    expect(leerPunto({ id: '1', nombre: 'A', tipo: 'alerta', lat: 1, lng: 2, radioKm: 40 })).toMatchObject({ radioKm: 40, codigo: null });
  });

  it('sin pronóstico el mapa sigue', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: SessionApi, useValue: { call: () => Promise.reject(new ApiError('caído', 503)) } }] });
    await expect(TestBed.inject(GeoService).clima([])).resolves.toEqual({ disponible: false, puntos: [] });
  });

  it('mide tramos, escribe duraciones y detecta nombres que chocan', () => {
    expect(largoDe([[0, 0], [1, 0], [1, 1]])).toBeCloseTo(222.4, 0);
    expect([duracion(0.5), duracion(-5), duracion(24), duracion(317)]).toEqual(['30 min', '5 h', '1 d', '13 d 5 h']);
    expect(choca({ x1: 0, x2: 10, y1: 0, y2: 10 }, [{ x1: 5, x2: 15, y1: 5, y2: 15 }])).toBe(true);
    expect(choca({ x1: 0, x2: 10, y1: 0, y2: 10 }, [{ x1: 11, x2: 15, y1: 0, y2: 15 }])).toBe(false);
  });
});
