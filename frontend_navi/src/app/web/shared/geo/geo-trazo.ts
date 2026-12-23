import { inject, Injectable, signal } from '@angular/core';
import type { Feature, Geometry } from 'geojson';
import { Marker, type MapMouseEvent } from 'maplibre-gl';
import {
  anclaEtiqueta, anilloRegular, cerrarAnillo, crearFigura, formatoArea, formatoKm, medirAnillo, problemaPoligono, type Figura, type TipoFigura,
} from './geo-dibujo';
import { GeoEstado } from './geo-estado';
import { GeoEtiquetas, separacionEtiquetaPx } from './geo-etiquetas';
import { GeoLienzo } from './geo-lienzo';
import { distanciaKm } from './geo-math';
import { escapar } from './geo-textos';
import type { Coordenada } from './geo.models';

/** Figuras dibujadas: se conservan en este navegador entre visitas (son apuntes de trabajo, no datos de la API). */
const claveFiguras = 'naviport.geo.figuras';
/** Distancia en píxeles para cerrar el polígono al hacer clic sobre su primer vértice. */
const radioCierrePx = 12;
/** Arrastre mínimo (px) para que soltar el botón fije la figura; por debajo se sigue con «mover y clic». */
const arrastreMinimoPx = 8;
/** Por debajo de este radio (km) la figura aún no tiene tamaño. */
const radioMinimoKm = 0.1;

function leerFiguras(): Figura[] {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(claveFiguras) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((f): f is Figura => typeof f?.id === 'string' && Array.isArray(f?.anillo)) : [];
  } catch {
    return [];
  }
}

/** Herramienta «Dibujar»: figuras regulares (centro y radio), polígonos vértice a vértice y la lista de figuras guardadas. */
@Injectable()
export class GeoTrazo {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly etiquetas = inject(GeoEtiquetas);
  private arrastrando = false;
  private numero: number;
  /** Figura elegida; `null` con la herramienta cerrada. */
  readonly tipo = signal<TipoFigura | null>(null);
  /** Trazo en curso: el centro de una figura regular o los vértices del polígono libre. */
  readonly vertices = signal<readonly Coordenada[]>([]);
  /** Radio de la figura regular en curso (km); lo fija el puntero o el campo «Radio». */
  readonly radioKm = signal(0);
  readonly vistaPrevia = signal('');
  readonly error = signal('');
  readonly figuras = this.estado.figuras;
  readonly figuraActiva = this.estado.figuraActiva;

  constructor() {
    this.figuras.set(leerFiguras());
    this.numero = this.figuras().reduce((maximo, figura) => Math.max(maximo, Number(figura.nombre.split(' ').pop()) || 0), 0);
  }

  // ---------- Trazo en curso ----------

  elegir(tipo: TipoFigura): void {
    this.tipo.set(tipo);
    this.cancelar();
    // El doble clic cierra el polígono: mientras se dibuja uno, no acerca el mapa.
    if (tipo === 'poligono') this.lienzo.mapa?.doubleClickZoom.disable();
    else this.lienzo.mapa?.doubleClickZoom.enable();
  }

  salir(): void {
    this.tipo.set(null);
    this.cancelar();
    this.lienzo.mapa?.doubleClickZoom.enable();
  }

  cancelar(): void {
    this.vertices.set([]);
    this.radioKm.set(0);
    this.soltarArrastre();
    this.vistaPrevia.set('');
    this.error.set('');
    this.dibujar();
  }

  deshacerVertice(): void {
    this.vertices.update(lista => lista.slice(0, -1));
    this.error.set('');
    this.dibujar();
  }

  /**
   * Figuras regulares con un solo punto: al pulsar se fija el centro y la figura crece con el puntero.
   * Si se arrastra, soltar la fija; si no, se sigue moviendo el puntero y un clic (o «Fijar figura») la confirma.
   */
  iniciarArrastre(evento: MapMouseEvent): void {
    const tipo = this.tipo();
    if (!tipo || tipo === 'poligono' || this.vertices().length || evento.originalEvent.button !== 0) return;
    this.vertices.set([[evento.lngLat.lng, evento.lngLat.lat]]);
    this.radioKm.set(0);
    this.arrastrando = true;
    this.lienzo.mapa?.dragPan.disable();
    this.dibujar();
  }

  terminarArrastre(evento: MapMouseEvent): void {
    if (!this.arrastrando) return;
    this.soltarArrastre();
    const centro = this.vertices()[0];
    if (!centro || !this.lienzo.mapa) return;
    const inicio = this.lienzo.mapa.project(centro);
    if (Math.hypot(inicio.x - evento.point.x, inicio.y - evento.point.y) >= arrastreMinimoPx) this.fijar();
  }

  private soltarArrastre(): void {
    if (!this.arrastrando) return;
    this.arrastrando = false;
    this.lienzo.mapa?.dragPan.enable();
  }

  moverPuntero(coord: Coordenada): void {
    if (this.vertices().length) this.dibujar(coord);
  }

  /** Campo «Radio (km)»: ajusta la figura en curso sin mover el puntero. */
  cambiarRadio(valor: number): void {
    if (!Number.isFinite(valor) || valor <= 0) return;
    this.radioKm.set(Math.min(valor, 5000));
    this.dibujar();
  }

  fijar(): void {
    const tipo = this.tipo();
    const centro = this.vertices()[0];
    const radioKm = this.radioKm();
    if (!tipo || tipo === 'poligono' || !centro || radioKm < radioMinimoKm) return;
    this.agregar(crearFigura(tipo, anilloRegular(tipo, centro, radioKm), ++this.numero, radioKm));
  }

  clic(coord: Coordenada): void {
    if (this.tipo() === 'poligono') this.clicPoligono(coord);
    else if (this.tipo()) this.clicRegular(coord);
  }

  private clicRegular(coord: Coordenada): void {
    const centro = this.vertices()[0];
    // El centro ya lo puso `iniciarArrastre`; un clic sin arrastre solo cuenta si la figura ya tiene tamaño.
    if (!centro) {
      this.vertices.set([coord]);
      this.dibujar();
    } else if (!this.arrastrando && this.radioKm() >= radioMinimoKm && distanciaKm(centro, coord) > 0) {
      this.radioKm.set(distanciaKm(centro, coord));
      this.fijar();
    }
  }

  private clicPoligono(coord: Coordenada): void {
    const vertices = this.vertices();
    if (vertices.length) {
      if (vertices.length >= 3 && this.estaCerca(vertices[0], coord)) {
        this.cerrarPoligono();
        return;
      }
      // Los clics del doble clic caen sobre el último vértice: no se repite (cruzaría los lados).
      if (this.estaCerca(vertices[vertices.length - 1], coord)) return;
    }
    this.vertices.set([...vertices, coord]);
    this.error.set('');
    this.dibujar();
  }

  private estaCerca(a: Coordenada, b: Coordenada): boolean {
    const mapa = this.lienzo.mapa;
    if (!mapa) return false;
    const uno = mapa.project(a);
    const otro = mapa.project(b);
    return Math.hypot(uno.x - otro.x, uno.y - otro.y) <= radioCierrePx;
  }

  cerrarPoligono(): void {
    const vertices = this.vertices();
    const problema = problemaPoligono(vertices);
    if (problema) {
      this.error.set(problema);
      return;
    }
    this.agregar(crearFigura('poligono', cerrarAnillo(vertices), ++this.numero));
  }

  /** Vista previa: la figura regular sigue al puntero; el polígono muestra sus vértices y el lado que se está trazando. */
  private dibujar(puntero?: Coordenada): void {
    const tipo = this.tipo();
    const vertices = this.vertices();
    const rasgos: Feature<Geometry>[] = vertices.map(coord => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }));
    if (tipo && tipo !== 'poligono' && vertices.length) {
      if (puntero) this.radioKm.set(distanciaKm(vertices[0], puntero));
      const radioKm = this.radioKm();
      if (radioKm >= radioMinimoKm) {
        const anillo = anilloRegular(tipo, vertices[0], radioKm);
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [anillo] } });
        // Radio visible: del centro al primer vértice (el más al norte).
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [vertices[0], anillo[0]] } });
        const { areaKm2, perimetroKm } = medirAnillo(anillo);
        this.vistaPrevia.set(`Área ${formatoArea(areaKm2)} · perímetro ${formatoKm(perimetroKm)}`);
      } else {
        this.vistaPrevia.set('');
      }
    } else if (tipo === 'poligono' && vertices.length) {
      const linea = puntero ? [...vertices, puntero] : [...vertices];
      if (linea.length > 1) rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } });
      if (linea.length > 2) {
        const anillo = cerrarAnillo(linea);
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [anillo] } });
        this.vistaPrevia.set(`${vertices.length} vértices · área ${formatoArea(medirAnillo(anillo).areaKm2)}`);
      } else {
        this.vistaPrevia.set(`${vertices.length} ${vertices.length === 1 ? 'vértice' : 'vértices'}`);
      }
    }
    this.lienzo.dibujar('dibujo', { type: 'FeatureCollection', features: rasgos });
  }

  // ---------- Figuras guardadas ----------

  private agregar(figura: Figura): void {
    this.figuras.update(lista => [...lista, figura]);
    this.figuraActiva.set(figura.id);
    this.guardar();
    this.cancelar();
    this.dibujarFiguras();
  }

  seleccionar(figura: Figura): void {
    this.figuraActiva.set(figura.id);
    this.dibujarFiguras();
    this.lienzo.encuadrar(figura.anillo, { padding: 120, maxZoom: 9, duration: 800 });
  }

  eliminar(id: string): void {
    this.figuras.update(lista => lista.filter(figura => figura.id !== id));
    if (this.figuraActiva() === id) this.figuraActiva.set(null);
    this.guardar();
    this.dibujarFiguras();
  }

  deshacerFigura(): void {
    const ultima = this.figuras().at(-1);
    if (ultima) this.eliminar(ultima.id);
  }

  limpiarFiguras(): void {
    this.figuras.set([]);
    this.figuraActiva.set(null);
    this.numero = 0;
    this.guardar();
    this.dibujarFiguras();
  }

  private guardar(): void {
    try {
      localStorage.setItem(claveFiguras, JSON.stringify(this.figuras()));
    } catch {
      // Sin almacenamiento (modo privado o cuota llena) las figuras siguen en pantalla durante la visita.
    }
  }

  dibujarFiguras(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa || !this.lienzo.listo) return;
    const { marcadoresFigura } = this.lienzo;
    const activa = this.figuraActiva();
    this.lienzo.dibujar('figuras', {
      type: 'FeatureCollection',
      features: this.figuras().map(figura => ({
        type: 'Feature', properties: { activa: figura.id === activa }, geometry: { type: 'Polygon', coordinates: [figura.anillo] },
      })),
    });
    const vigentes = new Set(this.figuras().map(figura => figura.id));
    for (const [id, marcador] of marcadoresFigura) {
      if (!vigentes.has(id)) { marcador.remove(); marcadoresFigura.delete(id); }
    }
    for (const figura of this.figuras()) {
      let marcador = marcadoresFigura.get(figura.id);
      if (!marcador) {
        const etiqueta = document.createElement('div');
        etiqueta.className = 'geo-figura-etiqueta';
        marcador = new Marker({ element: etiqueta, anchor: 'top', offset: [0, separacionEtiquetaPx] }).setLngLat(anclaEtiqueta(figura.anillo)).addTo(mapa);
        marcadoresFigura.set(figura.id, marcador);
      }
      const elemento = marcador.getElement();
      elemento.classList.toggle('activa', figura.id === activa);
      elemento.innerHTML = `<strong>${escapar(figura.nombre)}</strong><span>${formatoArea(figura.areaKm2)}</span>`;
    }
    this.etiquetas.programar();
  }
}
