import { LngLatBounds, type ExpressionSpecification, type Map as MapaGl, type StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import type { CapaMapa, Coordenada, EstadoMapa, TipoPunto } from './geo.models';

/**
 * Estilo del geovisor: mapa base, capas MapLibre y paleta por tema. Solo describe cómo se ve el mapa; los datos
 * y la interacción viven en la pantalla y sus piezas (ver `docs/web/ARQUITECTURA-WEB.md`).
 */

export type Base = 'neutro' | 'estandar' | 'satelital';

/** Colores de estado (sobrios, con buen contraste sobre el mapa claro y el oscuro). */
export const coloresEstado: Record<EstadoMapa, string> = {
  transito: '#0a6c8c',
  puerto: '#5b6573',
  demorado: '#9a5b00',
  desviado: '#c22f3d',
};

export const coloresTipo: Record<TipoPunto, string> = {
  puerto: '#1b365d',
  waypoint: '#0a6c8c',
  control: '#6b4fbb',
  alerta: '#c22f3d',
};

/** Corredor Shanghái – Américas centrado en el Pacífico (longitudes desenvueltas: -238 = 122° E). */
export const vistaCorredor = new LngLatBounds([-240, -18], [-62, 40]);
export const vacio: FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Silueta superior de portacontenedores, proa hacia arriba: la rotación del marcador la orienta según el rumbo. */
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
    // Calles: callejero completo con nombres de vías, terminales y zonas portuarias.
    calles: raster('World_Street_Map', 19, atribucionEsri),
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
    { id: 'base-calles', type: 'raster', source: 'calles', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
    { id: 'base-esri', type: 'raster', source: 'esri', layout: { visibility: 'none' } },
    { id: 'base-esri-etiquetas', type: 'raster', source: 'esri-etiquetas', layout: { visibility: 'none' } },
    { id: 'carta-nautica', type: 'raster', source: 'seamark', layout: { visibility: 'none' } },
  ],
};

/** Capas raster de cada mapa base; «Neutro» cambia de gris claro a gris oscuro con el tema. */
export function capasDeBase(base: Base, oscuro: boolean): readonly string[] {
  if (base === 'estandar') return ['base-calles'];
  if (base === 'satelital') return ['base-esri', 'base-esri-etiquetas'];
  return oscuro ? ['base-oscuro', 'base-oscuro-etiquetas'] : ['base-claro', 'base-claro-etiquetas'];
}

const todasLasBases = ['base-claro', 'base-claro-etiquetas', 'base-oscuro', 'base-oscuro-etiquetas', 'base-calles', 'base-esri', 'base-esri-etiquetas'];

export function aplicarBase(mapa: MapaGl, base: Base, oscuro: boolean): void {
  const visibles = new Set(capasDeBase(base, oscuro));
  for (const id of todasLasBases) mapa.setLayoutProperty(id, 'visibility', visibles.has(id) ? 'visible' : 'none');
}

/** Grosor que crece con el zoom: legible en la vista oceánica y sin tapar el puerto al acercarse. */
export const porZoom = (z1: number, z5: number, z9: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 1, z1, 5, z5, 9, z9];

/** Capas MapLibre de cada grupo que se alterna desde la leyenda (los puntos son marcadores HTML). */
export const capasDeGrupo: Record<Exclude<CapaMapa, 'puntos'>, readonly string[]> = {
  geocercas: ['geocercas-relleno', 'geocercas-borde'],
  rutas: ['rutas-borde', 'rutas-pendientes', 'rutas-estimadas', 'rutas-flechas'],
  estelas: ['estelas-borde', 'estelas', 'estelas-simuladas'],
  corredores: ['corredores', 'corredores-borde'],
  historial: ['historial-linea', 'historial-puntos'],
  calor: ['calor'],
};

/** Ancho real del corredor en píxeles a zoom 0 (MapLibre: el mundo mide 512 px), según la latitud media de la ruta. */
export function anchoCorredorZoom0(ruta: readonly Coordenada[], anchoTotalKm: number): number {
  const latMedia = ruta.reduce((suma, [, lat]) => suma + lat, 0) / Math.max(ruta.length, 1);
  const metrosPorPixel = (40_075_016.686 * Math.cos((latMedia * Math.PI) / 180)) / 512;
  return (anchoTotalKm * 1000) / metrosPorPixel;
}

/** Colores que dependen del tema: líneas, bordes y marcas que deben contrastar con el mapa base. */
interface Paleta {
  fondo: string;
  borde: string;
  bordeOpacidad: number;
  pendiente: string;
  corredor: string;
  corredorOpacidad: number;
  trazo: string;
  relleno: string;
}

const paletas: Record<'claro' | 'oscuro', Paleta> = {
  claro: {
    fondo: '#e4e7ea', borde: '#ffffff', bordeOpacidad: 0.8, pendiente: '#374151', corredor: '#1f2937', corredorOpacidad: 0.12,
    trazo: '#1f2937', relleno: '#ffffff',
  },
  // Grises neutros (sin tinte azul) sobre el gris oscuro de la base.
  oscuro: {
    fondo: '#1b1b1b', borde: '#0a0a0a', bordeOpacidad: 0.7, pendiente: '#d4d4d4', corredor: '#ffffff', corredorOpacidad: 0.1,
    trazo: '#f5f5f5', relleno: '#171717',
  },
};

export function aplicarPaleta(mapa: MapaGl, oscuro: boolean): void {
  const p = paletas[oscuro ? 'oscuro' : 'claro'];
  const pintar = (capa: string, propiedad: Parameters<MapaGl['setPaintProperty']>[1], valor: string | number) => {
    if (mapa.getLayer(capa)) mapa.setPaintProperty(capa, propiedad, valor);
  };
  pintar('fondo', 'background-color', p.fondo);
  for (const capa of ['rutas-borde', 'estelas-borde', 'ruta-activa-borde']) {
    pintar(capa, 'line-color', p.borde);
    pintar(capa, 'line-opacity', p.bordeOpacidad);
  }
  pintar('rutas-pendientes', 'line-color', p.pendiente);
  pintar('rutas-estimadas', 'line-color', p.pendiente);
  pintar('rutas-flechas', 'icon-color', p.pendiente);
  pintar('corredores', 'line-color', p.corredor);
  pintar('corredores', 'line-opacity', p.corredorOpacidad);
  pintar('corredores-borde', 'line-color', p.corredor);
  pintar('historial-linea', 'line-color', p.trazo);
  pintar('historial-puntos', 'circle-stroke-color', p.relleno);
  pintar('medicion', 'line-color', p.trazo);
  pintar('medicion-guia', 'line-color', p.trazo);
  pintar('medicion-vertices', 'circle-stroke-color', p.trazo);
  pintar('medicion-vertices', 'circle-color', p.relleno);
  pintar('catalogo', 'circle-color', p.relleno);
  pintar('catalogo', 'circle-stroke-color', oscuro ? '#e5e5e5' : '#1b365d');
  pintar('flota-virtual', 'circle-stroke-color', p.relleno);
  pintar('dibujo-vertices', 'circle-color', p.relleno);
}

/** Chevron de sentido. `sdf` permite teñirlo con `icon-color` (rutas) o dejarlo en el azul de la marca (ruta activa). */
function agregarFlechas(mapa: MapaGl): void {
  const lado = 40;
  const dibujar = (trazos: readonly { color: string; ancho: number }[]) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    if (!ctx) return null;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(26, 20);
    ctx.lineTo(14, 30);
    for (const { color, ancho } of trazos) {
      ctx.strokeStyle = color;
      ctx.lineWidth = ancho;
      ctx.stroke();
    }
    return ctx.getImageData(0, 0, lado, lado);
  };
  const activa = dibujar([{ color: '#005cff', ancho: 9 }, { color: '#ffffff', ancho: 4 }]);
  const ruta = dibujar([{ color: '#ffffff', ancho: 5 }]);
  if (activa) mapa.addImage('geo-flecha', activa, { pixelRatio: 2 });
  if (ruta) mapa.addImage('geo-flecha-ruta', ruta, { pixelRatio: 2, sdf: true });
}

/** Fuentes y capas del geovisor, de abajo arriba. `visibles` indica qué grupos de la leyenda arrancan encendidos. */
export function agregarCapas(mapa: MapaGl, visibles: Record<CapaMapa, boolean>): void {
  for (const id of ['calor', 'corredores', 'geocercas', 'figuras', 'catalogo', 'rutas', 'estelas', 'historial', 'flota-virtual', 'ruta-activa', 'dibujo', 'medicion']) {
    mapa.addSource(id, { type: 'geojson', data: vacio });
  }
  agregarFlechas(mapa);
  const visible = (capa: Exclude<CapaMapa, 'puntos'>) => ({ visibility: visibles[capa] ? 'visible' as const : 'none' as const });
  const redondo = { 'line-cap': 'round' as const, 'line-join': 'round' as const };

  // Mapa de calor debajo de todo: da contexto sin tapar líneas ni marcadores. Se desvanece al acercarse.
  mapa.addLayer({
    id: 'calor', type: 'heatmap', source: 'calor', maxzoom: 11, layout: visible('calor'),
    paint: {
      'heatmap-weight': ['interpolate', ['linear'], ['get', 'peso'], 0, 0, 6, 1],
      'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 1, 1.4, 5, 1.8, 9, 2.6],
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 1, 26, 4, 34, 7, 44, 9, 52],
      'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.85, 11, 0.3],
      'heatmap-color': [
        'interpolate', ['linear'], ['heatmap-density'],
        0, 'rgba(0, 92, 255, 0)', 0.15, 'rgba(0, 92, 255, 0.28)', 0.35, 'rgba(84, 160, 255, 0.55)',
        0.55, 'rgba(255, 209, 102, 0.75)', 0.75, 'rgba(255, 183, 3, 0.85)', 0.9, 'rgba(228, 87, 46, 0.9)', 1, 'rgba(180, 35, 24, 0.95)',
      ],
    },
  });
  // Corredor de tolerancia: banda del ancho real (±50 km) en la que un buque sigue «en ruta», con sus dos bordes
  // discontinuos (`line-gap-width` = ancho real). Crece con el zoom en base 2, como el propio mapa.
  // El zoom solo puede ir en el `interpolate` de primer nivel: el mínimo visible (6 px) se aplica en cada parada.
  const anchoReal: ExpressionSpecification = [
    'interpolate', ['exponential', 2], ['zoom'], 0, ['max', 6, ['get', 'ancho']], 12, ['max', 6, ['*', ['get', 'ancho'], 4096]],
  ];
  mapa.addLayer({
    id: 'corredores', type: 'line', source: 'corredores', layout: { ...visible('corredores'), ...redondo },
    paint: { 'line-color': '#1f2937', 'line-opacity': 0.12, 'line-width': anchoReal },
  });
  mapa.addLayer({
    id: 'corredores-borde', type: 'line', source: 'corredores', layout: { ...visible('corredores'), 'line-join': 'round' },
    paint: { 'line-color': '#1f2937', 'line-opacity': 0.5, 'line-width': 1, 'line-gap-width': anchoReal, 'line-dasharray': [4, 3] },
  });
  mapa.addLayer({ id: 'geocercas-relleno', type: 'fill', source: 'geocercas', layout: visible('geocercas'), paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['get', 'opacidad'] } });
  mapa.addLayer({
    id: 'geocercas-borde', type: 'line', source: 'geocercas', layout: visible('geocercas'),
    paint: { 'line-color': ['get', 'color'], 'line-width': porZoom(1.1, 1.6, 2.4), 'line-dasharray': [3, 2] },
  });
  // Figuras dibujadas: azul de la marca, la seleccionada más intensa.
  mapa.addLayer({
    id: 'figuras-relleno', type: 'fill', source: 'figuras',
    paint: { 'fill-color': '#005cff', 'fill-opacity': ['case', ['get', 'activa'], 0.24, 0.12], 'fill-opacity-transition': { duration: 250 } },
  });
  mapa.addLayer({
    id: 'figuras-borde', type: 'line', source: 'figuras', layout: { 'line-join': 'round' },
    paint: { 'line-color': '#005cff', 'line-width': ['case', ['get', 'activa'], 3, 2] },
  });
  // Tramo pendiente: borde del color del fondo + trazo discontinuo. La ruta estimada (sin ruta de referencia) va punteada.
  mapa.addLayer({
    id: 'rutas-borde', type: 'line', source: 'rutas', layout: { ...visible('rutas'), ...redondo },
    paint: { 'line-color': '#ffffff', 'line-width': porZoom(3.4, 5, 7.5), 'line-opacity': 0.8, 'line-blur': 0.5 },
  });
  mapa.addLayer({
    id: 'rutas-pendientes', type: 'line', source: 'rutas', filter: ['!', ['get', 'estimada']], layout: { ...visible('rutas'), 'line-join': 'round' },
    paint: { 'line-color': '#374151', 'line-width': porZoom(1.5, 2.2, 3.4), 'line-opacity': 0.9, 'line-dasharray': [2.4, 1.6] },
  });
  mapa.addLayer({
    id: 'rutas-estimadas', type: 'line', source: 'rutas', filter: ['get', 'estimada'], layout: { ...visible('rutas'), ...redondo },
    paint: { 'line-color': '#374151', 'line-width': porZoom(1.6, 2.4, 3.6), 'line-opacity': 0.85, 'line-dasharray': [0.1, 2] },
  });
  mapa.addLayer({
    id: 'rutas-flechas', type: 'symbol', source: 'rutas', minzoom: 1.5, layout: {
      ...visible('rutas'), 'symbol-placement': 'line', 'symbol-spacing': 170, 'icon-image': 'geo-flecha-ruta',
      'icon-size': porZoom(0.42, 0.58, 0.8), 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map',
    },
    paint: { 'icon-color': '#374151', 'icon-opacity': 0.85 },
  });
  // Tramo recorrido: continuo, más grueso y del color del estado. Lo que avanzó la simulación va discontinuo en el mismo color.
  mapa.addLayer({
    id: 'estelas-borde', type: 'line', source: 'estelas', layout: { ...visible('estelas'), ...redondo },
    paint: { 'line-color': '#ffffff', 'line-width': porZoom(4.6, 6.6, 10), 'line-opacity': 0.8, 'line-blur': 0.5 },
  });
  mapa.addLayer({
    id: 'estelas', type: 'line', source: 'estelas', filter: ['==', ['get', 'tramo'], 'recorrido'], layout: { ...visible('estelas'), ...redondo },
    paint: { 'line-color': ['get', 'color'], 'line-width': porZoom(2.6, 4, 6.2), 'line-opacity': 0.95 },
  });
  mapa.addLayer({
    id: 'estelas-simuladas', type: 'line', source: 'estelas', filter: ['==', ['get', 'tramo'], 'simulado'], layout: { ...visible('estelas'), 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': porZoom(2.4, 3.6, 5.6), 'line-opacity': 0.9, 'line-dasharray': [1.2, 0.8] },
  });
  // Posiciones que el buque seleccionado reportó a la API (serie temporal `posiciones`): verde = telemetría, gris = simulación.
  mapa.addLayer({
    id: 'historial-linea', type: 'line', source: 'historial', filter: ['==', ['geometry-type'], 'LineString'], layout: { ...visible('historial'), ...redondo },
    paint: { 'line-color': '#1f2937', 'line-width': 1.4, 'line-opacity': 0.75 },
  });
  mapa.addLayer({
    id: 'historial-puntos', type: 'circle', source: 'historial', filter: ['==', ['geometry-type'], 'Point'], layout: visible('historial'),
    paint: {
      'circle-radius': porZoom(2.6, 3.4, 5), 'circle-color': ['match', ['get', 'fuente'], 'telemetria', '#418e4a', '#8a8f98'],
      'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.4,
    },
  });
  // Simulación de carga: miles de buques en una sola capa de círculos (GPU), sin marcadores HTML.
  mapa.addLayer({
    id: 'flota-virtual', type: 'circle', source: 'flota-virtual',
    paint: {
      'circle-radius': porZoom(1.8, 3, 5), 'circle-color': '#0a6c8c', 'circle-opacity': 0.78,
      'circle-stroke-color': '#ffffff', 'circle-stroke-width': porZoom(0.4, 0.8, 1.2),
    },
  });
  // Buque seleccionado: halo, recorrido sólido, simulado y pendiente discontinuos y flechas de sentido, en el azul de la marca.
  mapa.addLayer({
    id: 'ruta-activa-halo', type: 'line', source: 'ruta-activa', layout: redondo,
    paint: { 'line-color': '#005cff', 'line-width': porZoom(10, 14, 20), 'line-opacity': 0.16, 'line-blur': 3 },
  });
  mapa.addLayer({ id: 'ruta-activa-borde', type: 'line', source: 'ruta-activa', layout: redondo, paint: { 'line-color': '#ffffff', 'line-width': porZoom(5.5, 7.5, 11) } });
  mapa.addLayer({
    id: 'ruta-activa-recorrido', type: 'line', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'recorrido'],
    layout: redondo, paint: { 'line-color': '#005cff', 'line-width': porZoom(3.2, 4.6, 7) },
  });
  mapa.addLayer({
    id: 'ruta-activa-simulado', type: 'line', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'simulado'],
    layout: { 'line-join': 'round' }, paint: { 'line-color': '#005cff', 'line-width': porZoom(3, 4.2, 6.4), 'line-dasharray': [1.2, 0.7] },
  });
  mapa.addLayer({
    id: 'ruta-activa-pendiente', type: 'line', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'pendiente'],
    layout: { 'line-join': 'round' }, paint: { 'line-color': '#005cff', 'line-width': porZoom(2.4, 3.2, 5), 'line-opacity': 0.75, 'line-dasharray': [1.6, 1.4] },
  });
  mapa.addLayer({
    id: 'ruta-activa-flechas', type: 'symbol', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'pendiente'],
    layout: {
      'symbol-placement': 'line', 'symbol-spacing': 110, 'icon-image': 'geo-flecha', 'icon-size': porZoom(0.55, 0.75, 1),
      'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-rotation-alignment': 'map',
    },
  });
  mapa.addLayer({
    id: 'catalogo', type: 'circle', source: 'catalogo', minzoom: 2,
    paint: {
      'circle-radius': porZoom(2.5, 3.8, 6), 'circle-color': '#ffffff', 'circle-stroke-color': '#1b365d', 'circle-stroke-width': 1.5,
      'circle-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0, 2.6, 1], 'circle-stroke-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0, 2.6, 1],
    },
  });
  // Trazo en curso (figura o polígono): relleno tenue, borde discontinuo y vértices.
  mapa.addLayer({ id: 'dibujo-relleno', type: 'fill', source: 'dibujo', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#005cff', 'fill-opacity': 0.1 } });
  mapa.addLayer({
    id: 'dibujo-linea', type: 'line', source: 'dibujo', filter: ['!=', ['geometry-type'], 'Point'],
    paint: { 'line-color': '#005cff', 'line-width': 2, 'line-dasharray': [2, 1.5] },
  });
  mapa.addLayer({
    id: 'dibujo-vertices', type: 'circle', source: 'dibujo', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 5, 'circle-color': '#ffffff', 'circle-stroke-color': '#005cff', 'circle-stroke-width': 2.5 },
  });
  // Medición: línea continua entre los puntos fijados, guía discontinua hasta el puntero y vértices numerados.
  mapa.addLayer({
    id: 'medicion', type: 'line', source: 'medicion', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!', ['get', 'guia']]],
    layout: redondo, paint: { 'line-color': '#1f2937', 'line-width': 2.6 },
  });
  mapa.addLayer({
    id: 'medicion-guia', type: 'line', source: 'medicion', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['get', 'guia']],
    paint: { 'line-color': '#1f2937', 'line-width': 1.6, 'line-opacity': 0.7, 'line-dasharray': [1.5, 1.5] },
  });
  mapa.addLayer({
    id: 'medicion-vertices', type: 'circle', source: 'medicion', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#1f2937', 'circle-stroke-width': 2.2 },
  });
}
