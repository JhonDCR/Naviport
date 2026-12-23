import { inject, Injectable } from '@angular/core';
import { Popup, type LngLatLike, type Offset } from 'maplibre-gl';
import { resumenBuque, type Buque } from './geo-buque';
import { GeoCapaFlota } from './geo-capa-flota';
import { GeoEstado } from './geo-estado';
import { coloresEstado, coloresTipo } from './geo-estilo';
import { crearFichaBuque, crearFichaPuerto, type AccionFicha, type DatosFichaBuque, type DatosFichaPuerto, type FichaBuque } from './geo-fichas';
import { GeoHistorial } from './geo-historial';
import { GeoLienzo } from './geo-lienzo';
import { distanciaKm } from './geo-math';
import { GeoMedicion } from './geo-medicion';
import { GeoTelemetria } from './geo-telemetria';
import { coordTexto, fechaTexto } from './geo-textos';
import { GeoTrazo } from './geo-trazo';
import { etiquetasEstado, etiquetasTipo, type Coordenada } from './geo.models';

/** Ficha flotante abierta sobre el mapa (una a la vez). */
interface FichaMapa { popup: Popup; tipo: 'buque' | 'punto' | 'catalogo'; id: string; buque?: FichaBuque }

/** Distancia a un puerto para considerar que una ruta empieza o termina en él. */
const radioPuertoKm = 60;

/** Desplazamiento de la ficha de un pin (anclado por abajo y de ~46 px de alto) según hacia dónde se abra. */
const desplazamientoPin: Offset = {
  center: [0, -22], top: [0, 6], bottom: [0, -46], left: [16, -22], right: [-16, -22],
  'top-left': [0, 6], 'top-right': [0, 6], 'bottom-left': [0, -46], 'bottom-right': [0, -46],
};

/** Fichas flotantes de buques, puntos y puertos (su contenido se arma en `geo-fichas.ts`). */
@Injectable()
export class GeoFichasMapa {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private readonly flota = inject(GeoCapaFlota);
  private readonly historial = inject(GeoHistorial);
  private readonly telemetria = inject(GeoTelemetria);
  private readonly medicion = inject(GeoMedicion);
  private readonly trazo = inject(GeoTrazo);
  private ficha?: FichaMapa;

  get abierta(): boolean {
    return !!this.ficha;
  }

  /** Clics sobre las capas interactivas del lienzo (las capas en sí se definen en `geo-estilo.ts`). */
  conectar(): void {
    const mapa = this.lienzo.mapa;
    if (!mapa) return;
    const midiendoODibujando = () => this.medicion.activa() || this.trazo.tipo() !== null;
    this.lienzo.resaltarAlPasar('catalogo', 'historial-puntos');
    mapa.on('click', 'flota-virtual', evento => {
      const rasgo = evento.features?.[0];
      if (!rasgo || midiendoODibujando() || this.estado.editando()) return;
      const props = rasgo.properties as { id: number; nudos: number };
      this.mostrarNota(evento.lngLat, `Buque virtual #${props.id + 1}`, `${props.nudos} kn · generado para la prueba de carga`);
    });
    mapa.on('click', 'catalogo', evento => {
      const rasgo = evento.features?.[0];
      if (!rasgo || this.estado.editando() || midiendoODibujando() || rasgo.geometry.type !== 'Point') return;
      this.abrirCatalogo(rasgo.properties as { id: string; nombre: string; pais: string }, rasgo.geometry.coordinates as Coordenada);
    });
    mapa.on('click', 'historial-puntos', evento => {
      const rasgo = evento.features?.[0];
      if (!rasgo || midiendoODibujando() || rasgo.geometry.type !== 'Point') return;
      const props = rasgo.properties as { fuente: string; registradaEn: string };
      this.mostrarNota(evento.lngLat, props.fuente === 'telemetria' ? 'Posición de telemetría' : 'Posición simulada',
        `${fechaTexto(props.registradaEn)} · ${coordTexto(rasgo.geometry.coordinates as Coordenada)}`);
    });
  }

  private mostrarNota(posicion: LngLatLike, titulo: string, detalle: string): void {
    const elemento = document.createElement('div');
    elemento.className = 'geo-ficha geo-ficha-mini';
    const cabecera = document.createElement('strong');
    cabecera.textContent = titulo;
    const texto = document.createElement('span');
    texto.textContent = detalle;
    elemento.append(cabecera, texto);
    new Popup({ closeButton: false, offset: 8, className: 'geo-popup' }).setLngLat(posicion).setDOMContent(elemento).addTo(this.lienzo.mapa!);
  }

  abrirBuque(buque: Buque, acciones: AccionFicha[]): void {
    const ficha = crearFichaBuque(this.datosBuque(buque), () => this.cerrar(), acciones);
    this.mostrar({ tipo: 'buque', id: buque.viaje.id, buque: ficha }, buque.coord, ficha.elemento, 22);
  }

  /** La ficha del buque lo acompaña y refresca sus datos en cada paso de la simulación. */
  actualizarBuque(): void {
    const ficha = this.ficha;
    if (ficha?.tipo !== 'buque' || !ficha.buque) return;
    const buque = this.estado.buque(ficha.id);
    if (!buque) return;
    ficha.popup.setLngLat(buque.coord);
    ficha.buque.actualizar(this.datosBuque(buque));
  }

  private datosBuque(buque: Buque): DatosFichaBuque {
    const resumen = resumenBuque(buque);
    return {
      nombre: resumen.nombre, codigo: `${resumen.codigo}${buque.viaje.imo !== '—' ? ' · IMO ' + buque.viaje.imo.replace(/^IMO-?/u, '') : ''}`,
      estado: etiquetasEstado[buque.estado], colorEstado: coloresEstado[buque.estado], origen: resumen.origen, destino: resumen.destino,
      avance: resumen.avance, coordenadas: coordTexto(buque.coord), actualizada: this.telemetria.actualizada(buque), fuente: resumen.fuenteTexto,
      fuenteNoReal: resumen.fuenteNoReal, rutaEstimada: buque.viaje.rutaEstimada,
    };
  }

  /** `alAbrirDetalle` lleva al formulario (o al detalle, si el rol no puede editar ese tipo de punto). */
  abrirPunto(id: string, alAbrirDetalle: () => void): void {
    const punto = this.estado.punto(id);
    if (!punto || !this.lienzo.mapa) return;
    const coord: Coordenada = [punto.lng, punto.lat];
    const datos: DatosFichaPuerto = {
      nombre: punto.nombre, tipo: etiquetasTipo[punto.tipo], colorTipo: coloresTipo[punto.tipo], codigo: punto.codigo,
      subtitulo: punto.notas ?? (punto.local ? 'Guardado solo en este navegador.' : ''),
      coordenadas: coordTexto(coord),
      filas: [
        { etiqueta: 'Geocerca', valor: punto.zona ? 'Zona poligonal' : punto.radioKm ? `${punto.radioKm} km de radio` : 'Sin geocerca' },
        { etiqueta: 'Actualizado', valor: punto.actualizado ? fechaTexto(punto.actualizado) : 'Sin cambios registrados' },
      ],
      buques: this.buquesEnPuerto(coord),
    };
    const elemento = crearFichaPuerto(datos, () => this.cerrar(), [
      this.accionAcercar(coord),
      { texto: this.estado.puedeEditar(punto) ? 'Editar punto' : 'Ver detalle', principal: true, alPulsar: alAbrirDetalle },
    ]);
    this.mostrar({ tipo: 'punto', id }, coord, elemento, desplazamientoPin);
  }

  private abrirCatalogo(puerto: { id: string; nombre: string; pais: string }, coord: Coordenada): void {
    const elemento = crearFichaPuerto({
      nombre: puerto.nombre, tipo: 'Puerto', colorTipo: coloresTipo.puerto, codigo: null,
      subtitulo: `${puerto.pais ? puerto.pais + ' · ' : ''}Catálogo de puertos`, coordenadas: coordTexto(coord), filas: [], buques: this.buquesEnPuerto(coord),
    }, () => this.cerrar(), [this.accionAcercar(coord)]);
    this.mostrar({ tipo: 'catalogo', id: puerto.id }, coord, elemento, 10);
  }

  private accionAcercar(coord: Coordenada): AccionFicha {
    return { texto: 'Acercar', alPulsar: () => this.lienzo.volar(coord, 7.5) };
  }

  /** Buques de la flota cuyo origen o destino está junto a esta posición. */
  private buquesEnPuerto(coord: Coordenada): string[] {
    return this.estado.buques.flatMap(buque => {
      const ruta = buque.viaje.ruta;
      if (distanciaKm(ruta[ruta.length - 1], coord) < radioPuertoKm) return [`${buque.viaje.buque} · llega`];
      if (distanciaKm(ruta[0], coord) < radioPuertoKm) return [`${buque.viaje.buque} · zarpa`];
      return [];
    });
  }

  private mostrar(datos: Omit<FichaMapa, 'popup'>, coord: Coordenada, elemento: HTMLElement, offset: Offset): void {
    if (!this.lienzo.mapa) return;
    this.cerrar();
    const popup = new Popup({ closeButton: false, offset, maxWidth: '300px', className: 'geo-popup geo-popup-ficha', focusAfterOpen: false })
      .setLngLat(coord).setDOMContent(elemento).addTo(this.lienzo.mapa);
    const ficha: FichaMapa = { ...datos, popup };
    this.ficha = ficha;
    // Un clic en el mapa también cierra la ficha (MapLibre): se limpia igual que con la «X».
    popup.on('close', () => {
      if (this.ficha !== ficha) return;
      this.ficha = undefined;
      this.alCerrar(ficha);
    });
  }

  cerrar(): void {
    const ficha = this.ficha;
    if (!ficha) return;
    this.ficha = undefined;
    ficha.popup.remove();
    this.alCerrar(ficha);
  }

  /** Si el buque solo estaba resaltado por la ficha flotante, cerrarla lo deselecciona. */
  private alCerrar(ficha: FichaMapa): void {
    if (ficha.tipo !== 'buque' || this.estado.detalleAbierto() || this.estado.seleccion()?.id !== ficha.id) return;
    this.estado.seleccion.set(null);
    this.historial.limpiar();
    this.flota.dibujar();
  }
}
