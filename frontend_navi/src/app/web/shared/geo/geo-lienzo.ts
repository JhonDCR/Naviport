import { DestroyRef, inject, Injectable, isDevMode } from '@angular/core';
import type { GeoJSON } from 'geojson';
import { LngLatBounds, Map as MapaGl, NavigationControl, ScaleControl, setWorkerUrl, type GeoJSONSource, type Marker } from 'maplibre-gl';
import { estiloBase } from './geo-estilo';
import type { Coordenada } from './geo.models';

const clasesPropias = /^(geo-|activo$)/u;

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
  readonly marcadoresBuque = new Map<string, Marker>();
  readonly marcadoresPuerto = new Map<string, Marker>();
  readonly marcadoresPunto = new Map<string, Marker>();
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
      center: [-110, 8],
      zoom: 1.8,
      minZoom: 0.8,
      maxPitch: 0,
      attributionControl: { compact: true },
      renderWorldCopies: true,
    });
    this.mapa = mapa;
    mapa.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    mapa.addControl(new ScaleControl({ unit: 'nautical', maxWidth: 120 }), 'bottom-left');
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

  fijarCursor(cursor: string): void {
    if (this.mapa) this.mapa.getCanvas().style.cursor = cursor;
  }

  mostrarCapas(ids: readonly string[], visible: boolean): void {
    if (this.listo) for (const id of ids) this.mapa?.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }

  /** La Tierra redonda o el mapa plano. */
  fijarGlobo(redondo: boolean): void {
    if (this.listo) this.mapa?.setProjection({ type: redondo ? 'globe' : 'mercator' });
  }

  /** Vuela a una posición; si el mapa ya está más cerca que `zoom`, conserva el suyo. */
  volar(centro: Coordenada, zoom: number, conFicha = false): void {
    this.mapa?.flyTo({ center: centro, offset: this.corrimiento(conFicha), zoom: Math.max(this.mapa.getZoom(), zoom), speed: 1.4, essential: true });
  }

  /** Con la ficha lateral abierta, el centro visible queda más a la izquierda (o más arriba, en el teléfono). */
  corrimiento(conFicha: boolean): [number, number] {
    const caja = this.mapa?.getContainer();
    if (!conFicha || !caja) return [0, 0];
    return matchMedia('(max-width: 900px)').matches ? [0, -caja.clientHeight * 0.3] : [-190, 0];
  }

  /** Encuadra todas las posiciones de una ruta o figura. */
  encuadrar(coords: readonly Coordenada[], opciones: Parameters<MapaGl['fitBounds']>[1]): void {
    const limites = coords.reduce((caja, coord) => caja.extend(coord), new LngLatBounds(coords[0], coords[0]));
    this.mapa?.fitBounds(limites, opciones);
  }
}
