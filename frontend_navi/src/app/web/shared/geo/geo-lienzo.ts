import { DestroyRef, inject, Injectable, isDevMode } from '@angular/core';
import type { GeoJSON } from 'geojson';
import { LngLatBounds, Map as MapaGl, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type Marker } from 'maplibre-gl';
import { capasDeGrupo, estiloBase } from './geo-estilo';
import type { CapaMapa, Coordenada } from './geo.models';

const clasesPropias = /^(geo-|estado-|activo$|local$)/u;

/** Cambia solo las clases propias del marcador: MapLibre usa las suyas (`maplibregl-marker…`) para posicionarlo. */
export function clases(elemento: HTMLElement, nuevas: readonly (string | false)[]): void {
  for (const clase of [...elemento.classList]) if (clasesPropias.test(clase)) elemento.classList.remove(clase);
  for (const clase of nuevas) if (clase) elemento.classList.add(clase);
}

/** El lienzo de MapLibre: lo crea, lo destruye y es la única vía de las demás piezas para dibujar en él. */
@Injectable()
export class GeoLienzo {
  mapa?: MapaGl;
  /** El estilo ya cargó: hay fuentes y capas en las que dibujar. */
  listo = false;
  /** Marcadores con nombre: los dibuja cada capa y `GeoEtiquetas` decide cuáles muestran el suyo. */
  readonly marcadoresPunto = new Map<string, Marker>();
  readonly marcadoresFigura = new Map<string, Marker>();
  private cursor = '';
  private observador?: ResizeObserver;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.observador?.disconnect();
      this.mapa?.remove();
      this.mapa = undefined;
    });
  }

  crear(contenedor: HTMLElement): MapaGl {
    // El worker se publica como asset (ver angular.json): así funciona igual con el servidor de desarrollo y en producción.
    setWorkerUrl(new URL('assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
    const mapa = new MapaGl({
      container: contenedor,
      style: estiloBase,
      center: [-150, 12],
      zoom: 1.7,
      minZoom: 1,
      maxPitch: 70,
      attributionControl: { compact: true },
      renderWorldCopies: true,
    });
    this.mapa = mapa;
    mapa.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    mapa.addControl(new ScaleControl({ unit: 'nautical', maxWidth: 120 }), 'bottom-right');
    // Una tesela que no carga (sin red) es normal y no se informa; un error de estilo, en desarrollo, sí debe verse.
    mapa.on('error', evento => {
      if (isDevMode() && !('tile' in evento) && !('sourceId' in evento)) console.warn('[geovisor]', evento.error?.message ?? evento);
    });
    // El panel lateral cambia el ancho del lienzo: MapLibre debe recalcular su tamaño.
    this.observador = new ResizeObserver(() => mapa.resize());
    this.observador.observe(contenedor);
    return mapa;
  }

  dibujar(fuente: string, datos: GeoJSON): void {
    if (this.listo) this.mapa?.getSource<GeoJSONSource>(fuente)?.setData(datos);
  }

  /** Cursor de la herramienta activa; sobre un elemento que se puede pulsar se cambia por la mano. */
  fijarCursor(cursor: string): void {
    this.cursor = cursor;
    if (this.mapa) this.mapa.getCanvas().style.cursor = cursor;
  }

  /** Cursor de mano al pasar por los elementos de estas capas. */
  resaltarAlPasar(...capas: string[]): void {
    const mapa = this.mapa;
    if (!mapa) return;
    for (const capa of capas) {
      mapa.on('mouseenter', capa, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', capa, () => { mapa.getCanvas().style.cursor = this.cursor; });
    }
  }

  /** Muestra u oculta cada grupo de capas, incluidos los marcadores de puntos. */
  aplicarCapas(capas: Record<CapaMapa, boolean>): void {
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    for (const [grupo, ids] of Object.entries(capasDeGrupo) as [Exclude<CapaMapa, 'puntos'>, readonly string[]][]) {
      for (const id of ids) mapa.setLayoutProperty(id, 'visibility', capas[grupo] ? 'visible' : 'none');
    }
    mapa.setLayoutProperty('catalogo', 'visibility', capas.puntos ? 'visible' : 'none');
    for (const marcador of this.marcadoresPunto.values()) marcador.getElement().style.display = capas.puntos ? '' : 'none';
  }

  /** Vuela a una posición; si el mapa ya está más cerca que `zoom`, conserva el suyo. */
  volar(centro: Coordenada, zoom: number): void {
    this.mapa?.flyTo({ center: centro, zoom: Math.max(this.mapa.getZoom(), zoom), speed: 1.4, essential: true });
  }

  /** Encuadra todas las posiciones de una ruta o figura. */
  encuadrar(coords: readonly Coordenada[], opciones: Parameters<MapaGl['fitBounds']>[1]): void {
    const limites = coords.reduce((caja, coord) => caja.extend(coord), new LngLatBounds(coords[0], coords[0]));
    this.mapa?.fitBounds(limites, opciones);
  }
}
