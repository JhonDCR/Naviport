import { inject, Injectable } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { Marker } from 'maplibre-gl';
import { GeoEstado } from './geo-estado';
import { coloresTipo } from './geo-estilo';
import { GeoEtiquetas } from './geo-etiquetas';
import { clases, GeoLienzo } from './geo-lienzo';
import { envolver, poligonoGeocerca } from './geo-math';
import { etiquetasTipo, type Coordenada, type GeoPunto, type PuertoPanorama, type TipoPunto } from './geo.models';

const dibujos: Record<TipoPunto, string> = {
  puerto: '<path d="M8 4.2v8M4 8.6c0 2.3 1.8 3.8 4 3.8s4-1.5 4-3.8M6 6.4h4"/><circle cx="8" cy="3.2" r="1.1"/>',
  alerta: '<path d="M8 3.4v5.4M8 11.9v.2"/>',
  control: '<path d="M4.4 8.3 7 10.9l4.8-5.4"/>',
  waypoint: '<circle cx="8" cy="8" r="2.2"/>',
};

/** Puertos, zonas y el marcador de la zona que se está creando. */
@Injectable()
export class GeoCapaPuntos {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly etiquetas = inject(GeoEtiquetas);
  private marcadorBorrador?: Marker;
  /** Lo que ocurre al pulsar, soltar o pasar el puntero; lo define la pantalla. */
  alPulsar: (tipo: 'puerto' | 'punto', id: string) => void = () => undefined;
  alPasar: (puerto: string | null) => void = () => undefined;
  alSoltar: (id: string, posicion: { lng: number; lat: number }) => void = () => undefined;

  dibujar(): void {
    if (!this.lienzo.mapa) return;
    this.dibujarZonas();
    const elegido = this.estado.seleccion()?.id;
    this.sincronizar(this.lienzo.marcadoresPuerto, this.estado.puertos(), puerto => this.crearPuerto(puerto), (marcador, puerto) => {
      const elemento = marcador.getElement();
      const activo = puerto.llegan.length + puerto.salen.length > 0;
      clases(elemento, ['geo-puerto', activo && 'geo-con-trafico', puerto.id === elegido && 'activo', elemento.classList.contains('geo-sin-nombre') && 'geo-sin-nombre']);
    });
    const { zonas } = this.estado.capas();
    // Mientras se edita aparecen también las zonas de los puertos, para poder moverlas.
    const puntos = this.estado.editando() ? this.estado.puntos() : zonas ? this.estado.zonas() : [];
    this.sincronizar(this.lienzo.marcadoresPunto, puntos, punto => this.crearPunto(punto), (marcador, punto) => {
      const arrastrable = this.estado.editando() && this.estado.puedeEditar(punto);
      const elemento = marcador.getElement();
      clases(elemento, ['geo-pin', punto.id === elegido && 'activo', arrastrable && 'geo-arrastrable', elemento.classList.contains('geo-sin-nombre') && 'geo-sin-nombre']);
      elemento.style.setProperty('--color-pin', coloresTipo[punto.tipo]);
      elemento.setAttribute('aria-label', `${etiquetasTipo[punto.tipo]}: ${punto.nombre}`);
      elemento.querySelector('svg')!.innerHTML = dibujos[punto.tipo];
      elemento.lastElementChild!.textContent = punto.nombre;
      marcador.setLngLat([punto.lng, punto.lat]);
      marcador.setDraggable(arrastrable);
    });
    this.etiquetas.programar();
  }

  /** Quita los marcadores que ya no están, crea los nuevos y actualiza todos. */
  private sincronizar<T extends { id: string }>(marcadores: Map<string, Marker>, datos: readonly T[], crear: (dato: T) => Marker, pintar: (marcador: Marker, dato: T) => void): void {
    const vigentes = new Set(datos.map(({ id }) => id));
    for (const [id, marcador] of marcadores) {
      if (!vigentes.has(id)) { marcador.remove(); marcadores.delete(id); }
    }
    for (const dato of datos) {
      let marcador = marcadores.get(dato.id);
      if (!marcador) {
        marcador = crear(dato);
        marcadores.set(dato.id, marcador);
      }
      pintar(marcador, dato);
    }
  }

  private crearPuerto(puerto: PuertoPanorama): Marker {
    const elemento = boton(`<i></i>`, puerto.ciudad, () => this.alPulsar('puerto', puerto.id));
    elemento.setAttribute('aria-label', `Puerto de ${puerto.ciudad}`);
    elemento.addEventListener('mouseenter', () => this.alPasar(puerto.id));
    elemento.addEventListener('mouseleave', () => this.alPasar(null));
    return new Marker({ element: elemento, opacityWhenCovered: '0' }).setLngLat([puerto.lng, puerto.lat]).addTo(this.lienzo.mapa!);
  }

  private crearPunto(punto: GeoPunto): Marker {
    const elemento = boton('<svg viewBox="0 0 16 16" aria-hidden="true"></svg>', punto.nombre, () => this.alPulsar('punto', punto.id));
    const marcador = new Marker({ element: elemento, opacityWhenCovered: '0' }).setLngLat([punto.lng, punto.lat]).addTo(this.lienzo.mapa!);
    marcador.on('dragend', () => this.alSoltar(punto.id, marcador.getLngLat()));
    return marcador;
  }

  /** Marcador provisional de la zona nueva: también se arrastra y actualiza el formulario. */
  dibujarBorrador(): void {
    const mapa = this.lienzo.mapa;
    const borrador = this.estado.borrador();
    if (!mapa || !borrador || borrador.id) {
      this.quitarBorrador();
      this.dibujarZonas();
      return;
    }
    if (!this.marcadorBorrador) {
      const elemento = document.createElement('div');
      elemento.className = 'geo-pin geo-arrastrable activo';
      elemento.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4v8M4 8h8"/></svg><span>Nueva</span>';
      const nuevo = new Marker({ element: elemento, draggable: true }).setLngLat([borrador.lng, borrador.lat]).addTo(mapa);
      this.marcadorBorrador = nuevo;
      nuevo.on('drag', () => {
        const { lng, lat } = nuevo.getLngLat();
        this.estado.borrador.update(actual => actual && { ...actual, lat: Number(lat.toFixed(5)), lng: Number(envolver(lng).toFixed(5)) });
        this.dibujarZonas();
      });
    }
    if (Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) this.marcadorBorrador.setLngLat([borrador.lng, borrador.lat]);
    this.dibujarZonas();
  }

  quitarBorrador(): void {
    this.marcadorBorrador?.remove();
    this.marcadorBorrador = undefined;
  }

  /** Lleva el marcador a una posición (vista previa del formulario o vuelta a la original) sin redibujar el resto. */
  colocar(id: string, { lng, lat }: { lng: number; lat: number }): void {
    if (Number.isFinite(lng) && Number.isFinite(lat)) this.lienzo.marcadoresPunto.get(id)?.setLngLat([lng, lat]);
  }

  private dibujarZonas(): void {
    const borrador = this.estado.borrador();
    const forma = (centro: Coordenada, radioKm: number, zona: Coordenada[] | null | undefined): Feature<Geometry> =>
      zona ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [zona] } } : poligonoGeocerca(centro, radioKm);
    const rasgos = this.estado.puntos().filter(punto => (punto.radioKm > 0 || punto.zona) && punto.id !== borrador?.id).map(punto => ({
      ...forma([punto.lng, punto.lat], punto.radioKm, punto.zona), properties: { color: coloresTipo[punto.tipo] },
    }));
    if (borrador && (borrador.radioKm > 0 || borrador.zona) && Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) {
      rasgos.push({ ...forma([borrador.lng, borrador.lat], borrador.radioKm, borrador.zona), properties: { color: coloresTipo[borrador.tipo] } });
    }
    this.lienzo.dibujar('zonas', { type: 'FeatureCollection', features: rasgos });
  }
}

/** Botón con un dibujo y un nombre; el nombre va como texto, nunca como HTML. */
function boton(dibujo: string, nombre: string, alPulsar: () => void): HTMLButtonElement {
  const elemento = document.createElement('button');
  elemento.type = 'button';
  elemento.innerHTML = dibujo;
  const etiqueta = document.createElement('span');
  etiqueta.textContent = nombre;
  elemento.append(etiqueta);
  elemento.addEventListener('click', evento => {
    evento.stopPropagation();
    alPulsar();
  });
  return elemento;
}
