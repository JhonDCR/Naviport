import { inject, Injectable } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { Marker } from 'maplibre-gl';
import { GeoEstado } from './geo-estado';
import { coloresTipo } from './geo-estilo';
import { GeoEtiquetas } from './geo-etiquetas';
import { clases, GeoLienzo } from './geo-lienzo';
import { envolver, poligonoGeocerca } from './geo-math';
import { escapar } from './geo-textos';
import { etiquetasTipo, type Coordenada, type GeoPunto, type TipoPunto } from './geo.models';

const simbolos: Record<TipoPunto, string> = { puerto: '⚓', alerta: '!', control: '◆', waypoint: '•' };

/** Puntos, geocercas, catálogo de puertos y el marcador del punto que se está creando. */
@Injectable()
export class GeoCapaPuntos {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly etiquetas = inject(GeoEtiquetas);
  private marcadorBorrador?: Marker;
  /** Lo que ocurre al pulsar un punto o soltarlo en otro sitio; lo define la pantalla. */
  alPulsar: (id: string) => void = () => undefined;
  alSoltar: (id: string, posicion: { lng: number; lat: number }) => void = () => undefined;

  dibujar(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa) return;
    const { marcadoresPunto } = this.lienzo;
    this.dibujarGeocercas();
    const vigentes = new Set(this.estado.puntos().map(punto => punto.id));
    for (const [id, marcador] of marcadoresPunto) {
      if (!vigentes.has(id)) { marcador.remove(); marcadoresPunto.delete(id); }
    }
    for (const punto of this.estado.puntos()) {
      const marcador = marcadoresPunto.get(punto.id) ?? this.crearMarcador(punto);
      const elemento = marcador.getElement();
      const arrastrable = this.estado.editando() && this.estado.puedeEditar(punto);
      clases(elemento, ['geo-pin', `geo-pin-${punto.tipo}`, this.estado.seleccion()?.id === punto.id && 'activo', !!punto.local && 'local', arrastrable && 'geo-arrastrable']);
      elemento.setAttribute('aria-label', `${etiquetasTipo[punto.tipo]}: ${punto.nombre}`);
      elemento.innerHTML = `<span class="geo-pin-cabeza"><b>${simbolos[punto.tipo]}</b></span><span class="geo-pin-nombre">${escapar(punto.codigo ?? punto.nombre)}</span>`;
      elemento.style.display = this.estado.capas().puntos ? '' : 'none';
      marcador.setLngLat([punto.lng, punto.lat]);
      marcador.setDraggable(arrastrable);
    }
    this.etiquetas.programar();
  }

  dibujarCatalogo(): void {
    this.lienzo.dibujar('catalogo', {
      type: 'FeatureCollection',
      features: this.estado.catalogo().map(puerto => ({ type: 'Feature', properties: { id: puerto.id, nombre: puerto.nombre, pais: puerto.pais }, geometry: { type: 'Point', coordinates: [puerto.lng, puerto.lat] } })),
    });
  }

  /** Marcador provisional del punto nuevo: también se arrastra y actualiza el formulario. */
  dibujarBorrador(): void {
    const mapa = this.lienzo.mapa;
    const borrador = this.estado.borrador();
    if (!mapa || !borrador || borrador.id) {
      this.quitarBorrador();
      this.dibujarGeocercas();
      return;
    }
    if (!this.marcadorBorrador) {
      const elemento = document.createElement('div');
      elemento.className = 'geo-pin geo-pin-borrador';
      elemento.innerHTML = '<span class="geo-pin-cabeza"><b>+</b></span><span class="geo-pin-nombre">Nuevo</span>';
      const nuevo = new Marker({ element: elemento, anchor: 'bottom', draggable: true }).setLngLat([borrador.lng, borrador.lat]).addTo(mapa);
      this.marcadorBorrador = nuevo;
      nuevo.on('drag', () => {
        const { lng, lat } = nuevo.getLngLat();
        this.estado.borrador.update(actual => actual && { ...actual, lat: Number(lat.toFixed(5)), lng: Number(envolver(lng).toFixed(5)) });
        this.dibujarGeocercas();
      });
    }
    if (Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) this.marcadorBorrador.setLngLat([borrador.lng, borrador.lat]);
    this.dibujarGeocercas();
  }

  quitarBorrador(): void {
    this.marcadorBorrador?.remove();
    this.marcadorBorrador = undefined;
  }

  /** Lleva el marcador a una posición (vista previa del formulario o vuelta a la original) sin redibujar el resto. */
  colocar(id: string, { lng, lat }: { lng: number; lat: number }): void {
    this.lienzo.marcadoresPunto.get(id)?.setLngLat([lng, lat]);
  }

  private dibujarGeocercas(): void {
    const borrador = this.estado.borrador();
    const forma = (centro: Coordenada, radioKm: number, zona: Coordenada[] | null | undefined): Feature<Geometry> =>
      zona ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [zona] } } : poligonoGeocerca(centro, radioKm);
    const visibles = this.estado.puntos().filter(punto => (punto.radioKm > 0 || punto.zona) && punto.id !== borrador?.id);
    const rasgos = visibles.map(punto => ({
      ...forma([punto.lng, punto.lat], punto.radioKm, punto.zona),
      properties: { color: coloresTipo[punto.tipo], opacidad: punto.tipo === 'alerta' ? 0.16 : 0.1 },
    }));
    if (borrador && (borrador.radioKm > 0 || borrador.zona) && Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) {
      rasgos.push({ ...forma([borrador.lng, borrador.lat], borrador.radioKm, borrador.zona), properties: { color: coloresTipo[borrador.tipo], opacidad: 0.22 } });
    }
    this.lienzo.dibujar('geocercas', { type: 'FeatureCollection', features: rasgos });
  }

  private crearMarcador(punto: GeoPunto): Marker {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.addEventListener('click', evento => {
      evento.stopPropagation();
      this.alPulsar(punto.id);
    });
    const marcador = new Marker({ element: elemento, anchor: 'bottom' }).setLngLat([punto.lng, punto.lat]).addTo(this.lienzo.mapa!);
    marcador.on('dragend', () => this.alSoltar(punto.id, marcador.getLngLat()));
    this.lienzo.marcadoresPunto.set(punto.id, marcador);
    return marcador;
  }
}
