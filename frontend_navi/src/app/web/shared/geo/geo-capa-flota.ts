import { inject, Injectable } from '@angular/core';
import type { Feature, LineString } from 'geojson';
import { Marker, type Map as MapaGl } from 'maplibre-gl';
import { GeoEstado } from './geo-estado';
import { coloresEstado, coloresMar, siluetaBuque } from './geo-estilo';
import { GeoEtiquetas } from './geo-etiquetas';
import { clases, GeoLienzo } from './geo-lienzo';
import { tramos } from './geo-math';
import { GeoPanel } from './geo-panel';
import { GeoTiempo } from './geo-tiempo';
import { etiquetasEstado, type Coordenada, type ViajeMapa } from './geo.models';

const linea = (coordinates: Coordenada[], properties: Record<string, unknown>): Feature<LineString> =>
  ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });

/** Buques, sus rutas y el mar que encontrarán, en el momento de la línea de tiempo. */
@Injectable()
export class GeoCapaFlota {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly tiempo = inject(GeoTiempo);
  private readonly panel = inject(GeoPanel);
  private readonly etiquetas = inject(GeoEtiquetas);
  /** Lo que ocurre al pulsar un buque o pasar el puntero por él; lo define la pantalla. */
  alPulsar: (id: string) => void = () => undefined;
  alPasar: (id: string | null) => void = () => undefined;

  dibujar(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa || !this.lienzo.listo) return;
    const activo = this.estado.buqueActivo()?.id;
    const visibles = this.panel.visibles();
    const rasgos: Feature[] = [];
    const vigentes = new Set<string>();
    for (const viaje of this.estado.viajes()) {
      const situacion = this.tiempo.situacion(viaje);
      // Un viaje terminado solo se ve navegando en el pasado; los demás, siempre que pasen el filtro.
      const fuera = viaje.estado === 'terminado' ? situacion.fase !== 'navegando' || !!visibles : !!visibles && !visibles.has(viaje.id) && viaje.id !== activo;
      if (fuera) continue;
      vigentes.add(viaje.id);
      const { recorrido, proyectado } = tramos(viaje.ruta, situacion.km);
      const datos = { color: coloresEstado[viaje.estado], activa: viaje.id === activo, tenue: !!activo && viaje.id !== activo };
      if (recorrido.length > 1) rasgos.push(linea(recorrido, { ...datos, tramo: 'hecho' }));
      if (proyectado.length > 1) rasgos.push(linea(proyectado, { ...datos, tramo: 'falta' }));
      this.marcar(mapa, viaje, situacion.coord, situacion.rumbo, viaje.id === activo, situacion.fase !== 'navegando');
    }
    for (const [id, marcador] of this.lienzo.marcadoresBuque) {
      if (!vigentes.has(id)) { marcador.remove(); this.lienzo.marcadoresBuque.delete(id); }
    }
    this.lienzo.dibujar('rutas', { type: 'FeatureCollection', features: rasgos });
    this.dibujarClima(activo, vigentes);
    this.etiquetas.programar();
  }

  private dibujarClima(activo: string | undefined, vigentes: ReadonlySet<string>): void {
    const puntos = this.estado.clima().puntos.filter(punto => activo
      ? punto.viajeId === activo
      // En la vista general solo se marca el mal tiempo; lo demás se ve al elegir un buque.
      : vigentes.has(punto.viajeId) && (punto.estado === 'agitado' || punto.estado === 'peligroso'));
    this.lienzo.dibujar('clima', {
      type: 'FeatureCollection',
      features: puntos.map(({ coord, hora, olasM, vientoNudos, estado }) => ({
        type: 'Feature', properties: { hora, olasM, vientoNudos, estado, color: coloresMar[estado] }, geometry: { type: 'Point', coordinates: coord },
      })),
    });
  }

  private marcar(mapa: MapaGl, viaje: ViajeMapa, coord: Coordenada, rumbo: number, activo: boolean, enPuerto: boolean): void {
    const marcador = this.lienzo.marcadoresBuque.get(viaje.id) ?? this.crearMarcador(mapa, viaje, coord);
    const elemento = marcador.getElement();
    clases(elemento, ['geo-buque', activo && 'activo', elemento.classList.contains('geo-agrupado') && 'geo-agrupado', enPuerto && 'geo-en-puerto', elemento.classList.contains('geo-sin-nombre') && 'geo-sin-nombre']);
    elemento.style.setProperty('--color-buque', coloresEstado[viaje.estado]);
    elemento.style.setProperty('--rumbo', `${rumbo}deg`);
    elemento.setAttribute('aria-label', `${viaje.buque.nombre}, ${etiquetasEstado[viaje.estado]}, hacia ${viaje.destino.ciudad}`);
    marcador.setLngLat(coord);
  }

  private crearMarcador(mapa: MapaGl, viaje: ViajeMapa, coord: Coordenada): Marker {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.innerHTML = siluetaBuque;
    const nombre = document.createElement('span');
    nombre.className = 'geo-buque-nombre';
    nombre.textContent = viaje.buque.nombre;
    elemento.dataset['nombre'] = viaje.buque.nombre;
    const cantidad = document.createElement('b');
    cantidad.className = 'geo-cantidad';
    elemento.append(cantidad, nombre);
    elemento.addEventListener('click', evento => {
      evento.stopPropagation();
      this.alPulsar(viaje.id);
    });
    elemento.addEventListener('mouseenter', () => this.alPasar(viaje.id));
    elemento.addEventListener('mouseleave', () => this.alPasar(null));
    const marcador = new Marker({ element: elemento, opacityWhenCovered: '0' }).setLngLat(coord).addTo(mapa);
    this.lienzo.marcadoresBuque.set(viaje.id, marcador);
    return marcador;
  }
}
