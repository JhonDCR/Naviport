import { construirCalor, minimoEventosReales, type EntradaCalor } from './geo-calor';
import type { GeoPunto } from './geo.models';

const zona = (tipo: GeoPunto['tipo'], lng: number, lat: number): GeoPunto =>
  ({ id: `${tipo}-${lng}`, nombre: tipo, codigo: null, tipo, lat, lng, radioKm: 10, notas: null, actualizado: null });

const base: EntradaCalor = {
  api: null,
  eventos: [],
  buques: [
    { coord: [-80, 5], estado: 'desviado', ruta: [[-80, 0], [-80, 10]] },
    { coord: [-79, 3], estado: 'transito', ruta: [[-79, 0], [-79, 6]] },
  ],
  puntos: [zona('alerta', -85, 5), zona('control', -79.7, 9.1), zona('puerto', -79.9, -2.3)],
  catalogo: [{ id: 'c1', nombre: 'Callao', pais: 'Perú', lng: -77.1, lat: -12 }],
};

const pesos = (capa: ReturnType<typeof construirCalor>) => capa.datos.features.map(rasgo => rasgo.properties.peso);

describe('construirCalor', () => {
  it('usa los eventos agregados por la API y no añade respaldo cuando hay suficientes', () => {
    const capa = construirCalor('incidencias', {
      ...base, api: { eventos: [{ lat: 9, lng: -79, peso: 12 }], flota: [], totalEventos: minimoEventosReales },
    });
    expect(capa.respaldo).toBe(false);
    expect(capa.reales).toBe(minimoEventosReales);
    // Celda de la API + buque desviado; el buque en tránsito no es una incidencia.
    expect(pesos(capa)).toEqual([12, 3]);
  });

  it('sin conexión usa los eventos del panel y completa con las zonas de alerta y control', () => {
    const capa = construirCalor('incidencias', {
      ...base,
      eventos: [{ tipo: 'desvio', lat: 4, lng: -81 }, { tipo: 'punto_creado', lat: 1, lng: 1 }, { tipo: 'geocerca_entrada', lat: null, lng: null }],
    });
    expect(capa.reales).toBe(1);
    expect(capa.respaldo).toBe(true);
    expect(pesos(capa)).toEqual([3, 3, 2.5, 1.5]);
  });

  it('en Actividad suma buques, muestras de ruta, posiciones de Redis y puertos', () => {
    const capa = construirCalor('actividad', { ...base, api: { eventos: [], flota: [{ lat: 0, lng: 0, peso: 1 }], totalEventos: 0 } });
    expect(capa.respaldo).toBe(false);
    expect(capa.reales).toBe(3);
    const lista = pesos(capa);
    expect(lista.filter(peso => peso === 2)).toHaveLength(3); // 2 buques + 1 puerto propio
    expect(lista.filter(peso => peso === 0.35).length).toBeGreaterThanOrEqual(4);
    expect(lista).toContain(1);
  });
});
