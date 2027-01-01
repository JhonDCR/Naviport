import type { ExpressionSpecification, Map as MapaGl, StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import type { CapaMapa, EstadoMapa, EstadoMar, TipoPunto } from './geo.models';

/** Estilo del mapa: fondo, capas y colores por tema. Solo describe cómo se ve; los datos viven en las demás piezas. */

export type Base = 'mapa' | 'satelite';

export const coloresEstado: Record<EstadoMapa, string> = { navegando: '#0b63ce', retrasado: '#e2590c', programado: '#64748b', terminado: '#64748b' };
export const coloresTipo: Record<TipoPunto, string> = { puerto: '#1b365d', waypoint: '#0a7c8c', control: '#6b4fbb', alerta: '#d12f3a' };
export const coloresMar: Record<EstadoMar, string> = { tranquilo: '#2e9e5b', moderado: '#e0a800', agitado: '#e2590c', peligroso: '#c81e2c' };

export const vacio: FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Portacontenedores visto desde arriba, proa al norte: el marcador lo gira según el rumbo. */
export const siluetaBuque = `<svg viewBox="0 0 24 48" aria-hidden="true"><path class="casco" d="M12 1.5c4.6 4.4 7 10 7 16.5v24.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V18C5 11.5 7.4 5.9 12 1.5Z"/>`
  + `<rect class="carga" x="7.6" y="15" width="8.8" height="5.4" rx="0.8"/><rect class="carga" x="7.6" y="21.6" width="8.8" height="5.4" rx="0.8"/>`
  + `<rect class="carga" x="7.6" y="28.2" width="8.8" height="5.4" rx="0.8"/><rect class="puente" x="7.2" y="36.2" width="9.6" height="4.6" rx="1"/></svg>`;

/** Servicios de teselas de Esri sin clave de API (el mismo servidor que la imagen satelital). */
const teselasEsri = (servicio: string) => [`https://server.arcgisonline.com/ArcGIS/rest/services/${servicio}/MapServer/tile/{z}/{y}/{x}`];
const atribucionEsri = '© Esri, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const raster = (servicio: string, maxzoom: number, attribution?: string) =>
  ({ type: 'raster' as const, tiles: teselasEsri(servicio), tileSize: 256, maxzoom, ...(attribution ? { attribution } : {}) });

export const estiloBase: StyleSpecification = {
  version: 8,
  sources: {
    // Neutro: base gris (clara u oscura según el tema) + capa de nombres aparte, para que rutas y marcadores destaquen.
    claro: raster('Canvas/World_Light_Gray_Base', 16, atribucionEsri),
    'claro-etiquetas': raster('Canvas/World_Light_Gray_Reference', 16),
    oscuro: raster('Canvas/World_Dark_Gray_Base', 16, atribucionEsri),
    'oscuro-etiquetas': raster('Canvas/World_Dark_Gray_Reference', 16),
    esri: raster('World_Imagery', 18, '© Esri, Maxar, Earthstar Geographics'),
    // Nombres de lugares y fronteras sobre la imagen satelital: sin ellos los puertos no se ubican.
    'esri-etiquetas': raster('Reference/World_Boundaries_and_Places', 18),
    seamark: {
      type: 'raster', tiles: ['https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18,
      attribution: '© <a href="https://www.openseamap.org" target="_blank" rel="noopener">OpenSeaMap</a>',
    },
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#e4e7ea' } },
    { id: 'base-claro', type: 'raster', source: 'claro', paint: { 'raster-contrast': 0.12, 'raster-fade-duration': 150 } },
    { id: 'base-claro-etiquetas', type: 'raster', source: 'claro-etiquetas', paint: { 'raster-fade-duration': 150 } },
    { id: 'base-oscuro', type: 'raster', source: 'oscuro', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
    { id: 'base-oscuro-etiquetas', type: 'raster', source: 'oscuro-etiquetas', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
    { id: 'base-esri', type: 'raster', source: 'esri', layout: { visibility: 'none' } },
    { id: 'base-esri-etiquetas', type: 'raster', source: 'esri-etiquetas', layout: { visibility: 'none' } },
    { id: 'carta-nautica', type: 'raster', source: 'seamark', layout: { visibility: 'none' } },
  ],
};

const capasDeBase: Record<Base, (oscuro: boolean) => readonly string[]> = {
  mapa: oscuro => oscuro ? ['base-oscuro', 'base-oscuro-etiquetas'] : ['base-claro', 'base-claro-etiquetas'],
  satelite: () => ['base-esri', 'base-esri-etiquetas'],
};
const todasLasBases = ['base-claro', 'base-claro-etiquetas', 'base-oscuro', 'base-oscuro-etiquetas', 'base-esri', 'base-esri-etiquetas'];

/** Fondo del mapa según la opción elegida y el tema del panel. */
export function aplicarBase(mapa: MapaGl, base: Base, oscuro: boolean): void {
  const visibles = new Set(capasDeBase[base](oscuro));
  for (const id of todasLasBases) mapa.setLayoutProperty(id, 'visibility', visibles.has(id) ? 'visible' : 'none');
  const sobreOscuro = oscuro || base === 'satelite';
  mapa.setPaintProperty('fondo', 'background-color', oscuro ? '#1b1b1b' : '#dfe4e8');
  mapa.setPaintProperty('rutas-borde', 'line-color', sobreOscuro ? '#111111' : '#ffffff');
  for (const capa of ['plan', 'medicion']) mapa.setPaintProperty(capa, 'line-color', sobreOscuro ? '#ffffff' : '#111827');
  mapa.setPaintProperty('medicion-puntos', 'circle-stroke-color', sobreOscuro ? '#111827' : '#ffffff');
  mapa.setPaintProperty('medicion-puntos', 'circle-color', sobreOscuro ? '#ffffff' : '#111827');
}

/** Grosor que crece con el zoom: legible en la vista del océano y sin tapar el puerto al acercarse. */
const porZoom = (z1: number, z5: number, z9: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 1, z1, 5, z5, 9, z9];

/** Capas de cada grupo que se enciende o apaga desde «Capas». */
export const capasDeGrupo: Record<CapaMapa, readonly string[]> = {
  rutas: ['rutas-borde', 'rutas-falta', 'rutas-hecho'], clima: ['clima'], zonas: ['zonas-relleno', 'zonas-borde'], nautica: ['carta-nautica'],
};

/** Fuentes y capas, de abajo arriba. */
export function agregarCapas(mapa: MapaGl): void {
  for (const id of ['zonas', 'rutas', 'clima', 'plan', 'dibujo', 'medicion']) mapa.addSource(id, { type: 'geojson', data: vacio });
  const redondo = { 'line-cap': 'round' as const, 'line-join': 'round' as const };
  // Con un buque elegido, las demás rutas pasan a segundo plano.
  const opacidad = (normal: number): ExpressionSpecification => ['case', ['get', 'tenue'], 0.22, normal];
  // El zoom solo puede ir en el primer nivel de la expresión: la ruta elegida, más gruesa, se decide en cada parada.
  const paso = (elegida: number, normal: number): ExpressionSpecification => ['case', ['get', 'activa'], elegida, normal];
  const ancho = (extra: number): ExpressionSpecification =>
    ['interpolate', ['linear'], ['zoom'], 1, paso(3.2 + extra, 2 + extra), 5, paso(4.6 + extra, 3 + extra), 9, paso(6.5 + extra, 4.5 + extra)];

  mapa.addLayer({ id: 'zonas-relleno', type: 'fill', source: 'zonas', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.14 } });
  mapa.addLayer({ id: 'zonas-borde', type: 'line', source: 'zonas', paint: { 'line-color': ['get', 'color'], 'line-width': 1.4 } });
  mapa.addLayer({ id: 'rutas-borde', type: 'line', source: 'rutas', filter: ['==', ['get', 'tramo'], 'hecho'], layout: redondo, paint: { 'line-color': '#ffffff', 'line-width': ancho(2.4), 'line-opacity': opacidad(0.9) } });
  mapa.addLayer({
    id: 'rutas-falta', type: 'line', source: 'rutas', filter: ['==', ['get', 'tramo'], 'falta'], layout: { 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': ancho(-0.6), 'line-opacity': opacidad(0.75), 'line-dasharray': [2, 1.6] },
  });
  mapa.addLayer({ id: 'rutas-hecho', type: 'line', source: 'rutas', filter: ['==', ['get', 'tramo'], 'hecho'], layout: redondo, paint: { 'line-color': ['get', 'color'], 'line-width': ancho(0), 'line-opacity': opacidad(1) } });
  mapa.addLayer({
    id: 'clima', type: 'circle', source: 'clima',
    paint: { 'circle-radius': porZoom(3.6, 6, 9), 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 },
  });
  mapa.addLayer({ id: 'plan', type: 'line', source: 'plan', layout: redondo, paint: { 'line-color': '#111827', 'line-width': porZoom(3, 4, 6) } });
  mapa.addLayer({ id: 'dibujo-relleno', type: 'fill', source: 'dibujo', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': coloresTipo.alerta, 'fill-opacity': 0.16 } });
  mapa.addLayer({ id: 'dibujo-linea', type: 'line', source: 'dibujo', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'line-color': coloresTipo.alerta, 'line-width': 2 } });
  mapa.addLayer({
    id: 'dibujo-puntos', type: 'circle', source: 'dibujo', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': coloresTipo.alerta, 'circle-stroke-width': 2.5 },
  });
  mapa.addLayer({ id: 'medicion', type: 'line', source: 'medicion', filter: ['==', ['geometry-type'], 'LineString'], layout: redondo, paint: { 'line-color': '#111827', 'line-width': 2.6 } });
  mapa.addLayer({
    id: 'medicion-puntos', type: 'circle', source: 'medicion', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 5, 'circle-color': '#111827', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
  });
}
