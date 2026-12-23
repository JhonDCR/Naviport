import { TestBed } from '@angular/core/testing';
import { crearBuque } from './geo-buque';
import { GeoEstado } from './geo-estado';
import { GeoPanel } from './geo-panel';
import { proveerEstado, puntoDePrueba, viajeDePrueba } from './geo-pruebas';

describe('GeoPanel', () => {
  function crear(modo: 'admin' | 'gerente'): GeoPanel {
    TestBed.configureTestingModule({ providers: [...proveerEstado(modo), GeoPanel] });
    const estado = TestBed.inject(GeoEstado);
    estado.buques = [viajeDePrueba({ id: 'a', buque: 'Andes' }), viajeDePrueba({ id: 'b', buque: 'Boreal', estadoViaje: 'retrasado' })].map(viaje => crearBuque(viaje, []));
    estado.puntos.set([puntoDePrueba({ id: 'p', nombre: 'Guayaquil', codigo: 'ECGYE', tipo: 'puerto' }), puntoDePrueba({ id: 'z' })]);
    return TestBed.inject(GeoPanel);
  }

  it('Gerencia abre en la flota y ve primero lo que requiere atención', () => {
    const panel = crear('gerente');
    expect(panel.pestana()).toBe('flota');
    expect(panel.lista().map(buque => buque.id)).toEqual(['b', 'a']);
    expect(panel.requierenAtencion()).toBe(1);
  });

  it('Administración abre en los puntos y conserva el orden de la flota', () => {
    const panel = crear('admin');
    expect(panel.pestana()).toBe('puntos');
    expect(panel.lista().map(buque => buque.id)).toEqual(['a', 'b']);
    expect(panel.conteoTipos()).toEqual({ puerto: 1, waypoint: 0, control: 0, alerta: 1 });
  });

  it('busca por nombre o código, y cada indicador se quita al pulsarlo otra vez', () => {
    const panel = crear('gerente');
    panel.busqueda.set(' ecgye ');
    expect(panel.puntosFiltrados().map(punto => punto.id)).toEqual(['p']);
    panel.limpiarFiltros();
    panel.verEstado('demorado');
    expect(panel.lista().map(buque => buque.id)).toEqual(['b']);
    panel.verEstado('demorado');
    expect(panel.hayFiltros()).toBe(false);
  });
});
