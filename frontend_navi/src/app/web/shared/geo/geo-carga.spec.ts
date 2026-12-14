import { avanzarFlota, flotaVirtualGeoJson, generarFlotaVirtual, nivelesCarga, posicionRapida, precalcularRuta } from './geo-carga';
import { distanciaKm, largoKm } from './geo-math';
import type { Coordenada } from './geo.models';

const ruta: Coordenada[] = [[-80, 0], [-80, 5], [-75, 5]];

describe('geo-carga', () => {
  it('precalcula la ruta con la misma longitud que Turf', () => {
    const precalculada = precalcularRuta(ruta);
    expect(precalculada.totalKm).toBeCloseTo(largoKm(ruta), 0);
    expect(precalculada.acumulado).toHaveLength(3);
  });

  it('interpola la posición y el rumbo dentro de cada tramo', () => {
    const precalculada = precalcularRuta(ruta);
    const medio = posicionRapida(precalculada, precalculada.acumulado[1] / 2);
    expect(medio.coord[0]).toBeCloseTo(-80, 5);
    expect(medio.coord[1]).toBeCloseTo(2.5, 1);
    expect(medio.rumbo).toBeCloseTo(0, 0);
    expect(posicionRapida(precalculada, 1e9).coord).toEqual([-75, 5]);
  });

  it('genera una flota reproducible y la mantiene dentro de la ruta al avanzar', () => {
    const rutas = [precalcularRuta(ruta)];
    const a = generarFlotaVirtual(nivelesCarga.estres.buques, rutas);
    const b = generarFlotaVirtual(nivelesCarga.estres.buques, rutas);
    expect(a).toHaveLength(1500);
    expect(a.slice(0, 5)).toEqual(b.slice(0, 5));
    avanzarFlota(a, rutas, 500);
    expect(a.every(buque => buque.km >= 0 && buque.km <= rutas[0].totalKm)).toBe(true);
  });

  it('dibuja cada buque como un punto GeoJSON cerca de su corredor', () => {
    const rutas = [precalcularRuta(ruta)];
    const flota = generarFlotaVirtual(50, rutas);
    const geojson = flotaVirtualGeoJson(flota, rutas);
    expect(geojson.features).toHaveLength(50);
    for (const [indice, rasgo] of geojson.features.entries()) {
      const eje = posicionRapida(rutas[0], flota[indice].km).coord;
      expect(distanciaKm(eje, rasgo.geometry.coordinates as Coordenada)).toBeLessThan(140);
    }
  });

  it('no genera buques sin rutas útiles', () => {
    expect(generarFlotaVirtual(10, [precalcularRuta([[0, 0], [0, 0.1]])])).toEqual([]);
  });
});
