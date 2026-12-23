import { inject, Injectable } from '@angular/core';
import type { Feature, LineString } from 'geojson';
import { Marker, type Map as MapaGl } from 'maplibre-gl';
import { tramosDe, umbralDesvioKm, type Buque } from './geo-buque';
import { GeoEstado } from './geo-estado';
import { anchoCorredorZoom0, coloresEstado, siluetaBuque } from './geo-estilo';
import { clases, GeoLienzo } from './geo-lienzo';
import { etiquetasEstado, type Coordenada } from './geo.models';

const linea = (coordinates: Coordenada[], properties: Record<string, unknown>): Feature<LineString> =>
  ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });

/** Buques, rutas, estelas y corredores. */
@Injectable()
export class GeoCapaFlota {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly marcadores = new Map<string, Marker>();
  /** Lo que ocurre al pulsar un buque y después de cada redibujo; lo define la pantalla. */
  alPulsar: (id: string) => void = () => undefined;
  alDibujar: () => void = () => undefined;

  dibujar(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa || !this.lienzo.listo) return;
    const seleccionado = this.estado.buqueActivo();
    const rutas: Feature[] = [];
    const estelas: Feature[] = [];
    const activa: Feature[] = [];
    for (const buque of this.estado.buques) {
      const { recorrido, simulado, pendiente } = tramosDe(buque);
      const color = coloresEstado[buque.estado];
      if (pendiente.length > 1) rutas.push(linea(pendiente, { estimada: buque.viaje.rutaEstimada }));
      if (recorrido.length > 1) estelas.push(linea(recorrido, { tramo: 'recorrido', color }));
      if (simulado.length > 1) estelas.push(linea(simulado, { tramo: 'simulado', color }));
      if (buque.viaje.id === seleccionado) {
        if (recorrido.length > 1) activa.push(linea(recorrido, { tramo: 'recorrido' }));
        if (simulado.length > 1) activa.push(linea(simulado, { tramo: 'simulado' }));
        if (pendiente.length > 1) activa.push(linea(pendiente, { tramo: 'pendiente' }));
      }
      this.marcar(mapa, buque, buque.viaje.id === seleccionado);
    }
    this.lienzo.dibujar('rutas', { type: 'FeatureCollection', features: rutas });
    this.lienzo.dibujar('estelas', { type: 'FeatureCollection', features: estelas });
    this.lienzo.dibujar('ruta-activa', { type: 'FeatureCollection', features: activa });
    // Con un buque seleccionado, el resto de rutas pasa a segundo plano.
    const hayActivo = activa.length > 0;
    mapa.setPaintProperty('rutas-pendientes', 'line-opacity', hayActivo ? 0.35 : 0.9);
    mapa.setPaintProperty('rutas-estimadas', 'line-opacity', hayActivo ? 0.35 : 0.85);
    mapa.setPaintProperty('rutas-flechas', 'icon-opacity', hayActivo ? 0.3 : 0.85);
    mapa.setPaintProperty('estelas', 'line-opacity', hayActivo ? 0.45 : 0.95);
    mapa.setPaintProperty('estelas-simuladas', 'line-opacity', hayActivo ? 0.4 : 0.9);
    this.alDibujar();
  }

  /** Corredor de tolerancia de cada ruta: cambia solo al cargar la flota (las rutas no se mueven). */
  dibujarCorredores(): void {
    this.lienzo.dibujar('corredores', {
      type: 'FeatureCollection',
      features: this.estado.buques.filter(buque => buque.viaje.ruta.length > 1).map(buque => ({
        type: 'Feature', properties: { ancho: anchoCorredorZoom0(buque.viaje.ruta, umbralDesvioKm * 2) },
        geometry: { type: 'LineString', coordinates: buque.viaje.ruta },
      })),
    });
  }

  private marcar(mapa: MapaGl, buque: Buque, activo: boolean): void {
    const marcador = this.marcadores.get(buque.viaje.id) ?? this.crearMarcador(mapa, buque);
    const elemento = marcador.getElement();
    clases(elemento, ['geo-buque', `estado-${buque.estado}`, activo && 'activo']);
    elemento.setAttribute('aria-label', `${buque.viaje.buque}, ${etiquetasEstado[buque.estado]}`);
    elemento.title = `${buque.viaje.buque} · ${etiquetasEstado[buque.estado]}`;
    marcador.setLngLat(buque.coord).setRotation(buque.rumbo);
  }

  private crearMarcador(mapa: MapaGl, buque: Buque): Marker {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.innerHTML = siluetaBuque;
    elemento.addEventListener('click', evento => {
      evento.stopPropagation();
      this.alPulsar(buque.viaje.id);
    });
    const marcador = new Marker({ element: elemento, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(buque.coord).addTo(mapa);
    this.marcadores.set(buque.viaje.id, marcador);
    return marcador;
  }
}
