import { TestBed } from '@angular/core/testing';
import { GeoAvisos } from './geo-avisos';
import { crearBuque } from './geo-buque';
import { GeoCapaCalor } from './geo-capa-calor';
import { GeoCapaFlota } from './geo-capa-flota';
import { GeoEstado } from './geo-estado';
import { GeoHistorial } from './geo-historial';
import { GeoLienzo } from './geo-lienzo';
import { GeoPruebaCarga } from './geo-prueba-carga';
import { proveerEstado, puntoDePrueba, viajeDePrueba } from './geo-pruebas';
import { GeoRegistro } from './geo-registro';
import { GeoSimulador } from './geo-simulador';
import { GeoService } from './geo.service';

describe('GeoSimulador', () => {
  const api = { reportarPosicion: vi.fn(async () => undefined), registrarEvento: vi.fn(async () => undefined), eventos: vi.fn(async () => []) };
  let simulador: GeoSimulador;
  let estado: GeoEstado;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        ...proveerEstado('gerente'), GeoLienzo, GeoAvisos, GeoCapaFlota, GeoCapaCalor, GeoHistorial, GeoPruebaCarga, GeoRegistro, GeoSimulador,
        { provide: GeoService, useValue: api },
      ],
    });
    simulador = TestBed.inject(GeoSimulador);
    estado = TestBed.inject(GeoEstado);
    // La zona empieza a unos 6 km de la salida: a 20 nudos y 20x se cruza en el primer paso.
    estado.puntos.set([puntoDePrueba({ lat: 1, radioKm: 105 })]);
    estado.buques = [crearBuque(viajeDePrueba(), estado.puntos())];
  });
  afterEach(() => vi.useRealTimers());

  it('mueve la flota, reporta la posición y registra una sola vez la entrada a la geocerca', () => {
    simulador.velocidad.set(20);
    simulador.alternar();
    vi.advanceTimersByTime(600);
    expect(estado.horasSimuladas()).toBeCloseTo(12, 6);
    expect(estado.buques[0].recorridoKm).toBeGreaterThan(400);
    expect(api.reportarPosicion).toHaveBeenCalledTimes(1);
    const tipos = (api.registrarEvento.mock.calls as unknown as [{ tipo: string }][]).map(([evento]) => evento.tipo);
    expect(tipos).toEqual(['geocerca_entrada', 'geocerca_salida']);
    expect(simulador.activa()).toBe(true);
  });

  it('se detiene sola cuando todos llegan', () => {
    simulador.velocidad.set(20);
    simulador.alternar();
    vi.advanceTimersByTime(60_000);
    expect(estado.buques[0].estado).toBe('puerto');
    expect(simulador.reproduciendo()).toBe(false);
  });

  it('avisa y registra el desvío, y no lo repite al corregir el rumbo', () => {
    simulador.alternarDesvio('viaje-1');
    expect(estado.buques[0].estado).toBe('desviado');
    expect(TestBed.inject(GeoAvisos).lista()[0]).toMatchObject({ titulo: 'Desvío de ruta', nivel: 'alerta' });
    simulador.alternarDesvio('viaje-1');
    expect(estado.buques[0].estado).toBe('transito');
    expect(api.registrarEvento).toHaveBeenCalledTimes(1);
  });

  it('al reiniciar vuelve a la última posición reportada', () => {
    simulador.alternar();
    vi.advanceTimersByTime(1000);
    simulador.reiniciar();
    expect(estado.buques[0].recorridoKm).toBe(0);
    expect(simulador.activa()).toBe(false);
  });
});
