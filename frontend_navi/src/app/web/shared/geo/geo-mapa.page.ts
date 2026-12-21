import {
  afterNextRender, Component, computed, DestroyRef, ElementRef, HostListener, inject, signal, viewChild, ViewEncapsulation,
} from '@angular/core';
import { WebAyudaComponent } from '../ui/web-ayuda.component';
import { ActivatedRoute } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  analyticsOutline, arrowUndoOutline, boatOutline, checkmarkOutline, chevronBackOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline,
  closeOutline, compassOutline, contractOutline, createOutline, cubeOutline, expandOutline, eyeOffOutline, eyeOutline, flameOutline, layersOutline,
  locateOutline, pause, play, refreshOutline, searchOutline, shapesOutline, speedometerOutline, trashOutline,
} from 'ionicons/icons';
import type { Feature, FeatureCollection, Geometry, LineString } from 'geojson';
import {
  LngLatBounds, Map as MapaGl, Marker, NavigationControl, Popup, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent,
  type ExpressionSpecification, type StyleSpecification,
} from 'maplibre-gl';
import { WebSessionService } from '../../acceso/web-session.service';
import { ApiError } from '../api/session-api';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import {
  dentroDeGeocerca, desplazar, desvioKm, distanciaKm, envolver, etaHoras, kmAMillas, largoKm, nudosAKmh, poligonoGeocerca, posicionEn,
  tramos,
} from './geo-math';
import { construirCalor, type DatosCalorApi, type ModoCalor } from './geo-calor';
import {
  avanzarFlota, flotaVirtualGeoJson, generarFlotaVirtual, nivelesCarga, precalcularRuta, type BuqueVirtual, type NivelCarga, type RutaPrecalculada,
} from './geo-carga';
import {
  anclaEtiqueta, anilloRegular, cerrarAnillo, crearFigura, dentroDeZona, etiquetasFigura, formatoArea, formatoKm, medirAnillo, normalizarAnillo, problemaPoligono,
  tiposFigura, tramosMedicion, type Figura, type TipoFigura,
} from './geo-dibujo';
import { etiquetasImagen, imagenDe, imagenesLugar, rutaImagen, type ImagenLugar } from './geo-lugares';
import {
  capasMapa, estadosMapa, etiquetasCapa, etiquetasEstado, etiquetasEvento, etiquetasTipo, filtrosEvento, rutasReferencia, tiposGerencia, tiposPunto,
  type BorradorPunto, type CapaMapa, type Contenedor, type Coordenada, type EstadoMapa, type EventoGeo, type FiltroEvento, type GeoPunto,
  type PuertoCatalogo, type TipoPunto, type ViajeMapa,
} from './geo.models';
import { GeoService, geocercaCercana } from './geo.service';

type Modo = 'gerente' | 'admin';
type Base = 'estandar' | 'claro' | 'satelital';
type Velocidad = 1 | 5 | 20;

/** Estado mutable de un buque en la simulación; `version` avisa a la vista de cada cambio. */
interface Buque {
  viaje: ViajeMapa;
  totalKm: number;
  recorridoKm: number;
  coord: Coordenada;
  rumbo: number;
  /** Separación lateral simulada respecto a la ruta (km); 0 = en ruta. */
  desvioLateral: number;
  estado: EstadoMapa;
  geocercas: Set<string>;
  ultimoReporte: number;
}

interface Aviso { id: number; titulo: string; detalle: string; nivel: 'info' | 'alerta' }

const pasoMs = 200;
const reporteMs = 2500;
const umbralDesvioKm = 50;
/** Corredor Shanghái – Américas centrado en el Pacífico (longitudes desenvueltas: -238 = 122° E). */
const vistaCorredor = new LngLatBounds([-240, -18], [-62, 40]);
const vacio: FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Colores de estado (claros y sobrios, con buen contraste sobre el mapa). */
const coloresEstado: Record<EstadoMapa, string> = {
  transito: '#0a6c8c',
  puerto: '#4b5b70',
  demorado: '#b26a00',
  desviado: '#c22f3d',
};
const coloresTipo: Record<TipoPunto, string> = {
  puerto: '#1b365d',
  waypoint: '#0a6c8c',
  control: '#6b4fbb',
  alerta: '#c22f3d',
};

/** Silueta superior de portacontenedores, proa hacia arriba: la rotación del marcador la orienta según el rumbo. */
const siluetaBuque = `<svg viewBox="0 0 24 48" aria-hidden="true"><path class="casco" d="M12 1.5c4.6 4.4 7 10 7 16.5v24.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V18C5 11.5 7.4 5.9 12 1.5Z"/>`
  + `<rect class="carga" x="7.6" y="15" width="8.8" height="5.4" rx="0.8"/><rect class="carga" x="7.6" y="21.6" width="8.8" height="5.4" rx="0.8"/>`
  + `<rect class="carga" x="7.6" y="28.2" width="8.8" height="5.4" rx="0.8"/><rect class="puente" x="7.2" y="36.2" width="9.6" height="4.6" rx="1"/></svg>`;

/** Servicios de teselas de Esri sin clave de API (el mismo servidor que la imagen satelital). */
const teselasEsri = (servicio: string) => [`https://server.arcgisonline.com/ArcGIS/rest/services/${servicio}/MapServer/tile/{z}/{y}/{x}`];
const atribucionEsri = '© Esri, HERE, Garmin, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

const estiloBase: StyleSpecification = {
  version: 8,
  sources: {
    // Claro: base gris neutra + capa de nombres aparte, para que rutas y marcadores destaquen sin perder ciudades ni puertos.
    claro: { type: 'raster', tiles: teselasEsri('Canvas/World_Light_Gray_Base'), tileSize: 256, maxzoom: 16, attribution: atribucionEsri },
    'claro-etiquetas': { type: 'raster', tiles: teselasEsri('Canvas/World_Light_Gray_Reference'), tileSize: 256, maxzoom: 16 },
    // Calles: callejero completo con nombres de vías, terminales y zonas portuarias.
    calles: { type: 'raster', tiles: teselasEsri('World_Street_Map'), tileSize: 256, maxzoom: 19, attribution: atribucionEsri },
    esri: { type: 'raster', tiles: teselasEsri('World_Imagery'), tileSize: 256, maxzoom: 18, attribution: '© Esri, Maxar, Earthstar Geographics' },
    // Nombres de lugares y fronteras sobre la imagen satelital: sin ellos los puertos no se ubican.
    'esri-etiquetas': { type: 'raster', tiles: teselasEsri('Reference/World_Boundaries_and_Places'), tileSize: 256, maxzoom: 18 },
    seamark: {
      type: 'raster', tiles: ['https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 18,
      attribution: '© <a href="https://www.openseamap.org" target="_blank" rel="noopener">OpenSeaMap</a>',
    },
  },
  layers: [
    { id: 'fondo', type: 'background', paint: { 'background-color': '#e4e7ea' } },
    { id: 'base-claro', type: 'raster', source: 'claro', paint: { 'raster-contrast': 0.12, 'raster-fade-duration': 150 } },
    { id: 'base-claro-etiquetas', type: 'raster', source: 'claro-etiquetas', paint: { 'raster-fade-duration': 150 } },
    { id: 'base-calles', type: 'raster', source: 'calles', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 150 } },
    { id: 'base-esri', type: 'raster', source: 'esri', layout: { visibility: 'none' } },
    { id: 'base-esri-etiquetas', type: 'raster', source: 'esri-etiquetas', layout: { visibility: 'none' } },
    { id: 'carta-nautica', type: 'raster', source: 'seamark', layout: { visibility: 'none' } },
  ],
};

/** Grosor que crece con el zoom: legible en la vista oceánica y sin tapar el puerto al acercarse. */
const porZoom = (z1: number, z5: number, z9: number): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], 1, z1, 5, z5, 9, z9];

/** Capas MapLibre de cada grupo que se alterna desde la leyenda. */
const capasDeGrupo: Record<Exclude<CapaMapa, 'puntos'>, readonly string[]> = {
  geocercas: ['geocercas-relleno', 'geocercas-borde'],
  rutas: ['rutas-borde', 'rutas-pendientes'],
  estelas: ['estelas-borde', 'estelas'],
  calor: ['calor'],
};

/** Zoom desde el que se muestra el nombre de cada tipo de punto; las colisiones se resuelven por prioridad. */
const zoomEtiqueta: Record<TipoPunto, number> = { puerto: 1.4, control: 2.4, alerta: 3, waypoint: 4 };
const prioridadTipo: Record<TipoPunto, number> = { puerto: 0, control: 1, alerta: 2, waypoint: 3 };
const gravedad: Record<EstadoMapa, number> = { desviado: 0, demorado: 1, transito: 2, puerto: 3 };

/** Figuras dibujadas: se conservan en este navegador entre visitas (son apuntes de trabajo, no datos de la API). */
const claveFiguras = 'naviport.geo.figuras';
/** Distancia en píxeles para cerrar el polígono al hacer clic sobre su primer vértice. */
const radioCierrePx = 12;
/** Arrastre mínimo (px) para que soltar el botón fije la figura; por debajo se sigue con «mover y clic». */
const arrastreMinimoPx = 8;
/** Separación (px) entre la figura y su etiqueta. */
const separacionEtiquetaPx = 8;
const maxPuntosMedida = 30;

function leerFiguras(): Figura[] {
  try {
    const guardado: unknown = JSON.parse(localStorage.getItem(claveFiguras) ?? '[]');
    return Array.isArray(guardado) ? guardado.filter((f): f is Figura => typeof f?.id === 'string' && Array.isArray(f?.anillo)) : [];
  } catch {
    return [];
  }
}

const clasesPropias = /^(geo-|estado-|activo$|local$)/u;

/** Cambia solo las clases propias del marcador: MapLibre usa las suyas (`maplibregl-marker…`) para posicionarlo. */
function clases(elemento: HTMLElement, nuevas: readonly (string | false)[]): void {
  for (const clase of [...elemento.classList]) if (clasesPropias.test(clase)) elemento.classList.remove(clase);
  for (const clase of nuevas) if (clase) elemento.classList.add(clase);
}

function horasTexto(horas: number): string {
  if (horas < 1) return `${Math.round(horas * 60)} min`;
  const dias = Math.floor(horas / 24);
  const resto = Math.round(horas % 24);
  return dias ? `${dias} d ${resto} h` : `${resto} h`;
}

function coordTexto([lng, lat]: Coordenada): string {
  const lon = envolver(lng);
  return `${Math.abs(lat).toFixed(3)}° ${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(3)}° ${lon >= 0 ? 'E' : 'O'}`;
}

const fechaHora = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const entero = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 0 });

/**
 * Mapa táctico de Gerencia y Administración: flota en vivo sobre MapLibre (2D/3D), rutas, geocercas y puntos editables,
 * telemetría con Turf y un simulador que reporta posiciones a la API (Redis) y eventos de geocerca (MongoDB).
 */
@Component({
  selector: 'app-geo-mapa-page',
  templateUrl: './geo-mapa.page.html',
  styleUrl: './geo-mapa.page.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [WebAyudaComponent, ConfirmDialogComponent, IonIcon],
})
export class GeoMapaPage {
  private readonly geo = inject(GeoService);
  private readonly sesion = inject(WebSessionService);
  private readonly contenedorMapa = viewChild.required<ElementRef<HTMLElement>>('mapa');
  private readonly confirmacion = viewChild.required(ConfirmDialogComponent);
  private readonly vida = new AbortController();
  readonly modo: Modo = inject(ActivatedRoute).snapshot.data['mode'] === 'admin' ? 'admin' : 'gerente';
  readonly esAdmin = computed(() => this.sesion.session()?.usuario.rol === 'admin');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly icons = {
    analyticsOutline, arrowUndoOutline, boatOutline, checkmarkOutline, chevronBackOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline,
    closeOutline, compassOutline, contractOutline, createOutline, cubeOutline, expandOutline, eyeOffOutline, eyeOutline, flameOutline, layersOutline,
    locateOutline, pause, play, refreshOutline, searchOutline, shapesOutline, speedometerOutline, trashOutline,
  };
  readonly tiposFigura = tiposFigura;
  readonly etiquetasFigura = etiquetasFigura;
  readonly imagenesLugar = imagenesLugar;
  readonly etiquetasImagen = etiquetasImagen;
  readonly rutaImagen = rutaImagen;
  readonly formatoArea = formatoArea;
  readonly formatoKm = formatoKm;
  readonly nivelesCarga = nivelesCarga;
  readonly clavesCarga = Object.keys(nivelesCarga) as NivelCarga[];
  readonly etiquetasCortas: Record<TipoPunto, string> = { puerto: 'Puertos', waypoint: 'Waypoints', control: 'Controles', alerta: 'Alertas' };
  readonly capasLeyenda = capasMapa;
  readonly etiquetasCapa = etiquetasCapa;
  readonly filtrosEvento = filtrosEvento;
  readonly clavesFiltroEvento = Object.keys(filtrosEvento) as FiltroEvento[];
  readonly estados = estadosMapa;
  readonly etiquetasEstado = etiquetasEstado;
  readonly etiquetasTipo = etiquetasTipo;
  readonly etiquetasEvento = etiquetasEvento;
  readonly coloresEstado = coloresEstado;
  readonly coloresTipo = coloresTipo;
  readonly tiposLeyenda = tiposPunto;
  readonly bases: readonly { clave: Base; nombre: string }[] = [
    { clave: 'claro', nombre: 'Claro' }, { clave: 'estandar', nombre: 'Calles' }, { clave: 'satelital', nombre: 'Satélite' },
  ];
  readonly velocidades: readonly Velocidad[] = [1, 5, 20];

  // Datos
  private buques: Buque[] = [];
  private contenedores = new Map<string, Contenedor[]>();
  readonly version = signal(0);
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly enLinea = signal(true);
  readonly flotaDemo = signal(false);
  readonly puntos = signal<readonly GeoPunto[]>([]);
  readonly catalogo = signal<readonly PuertoCatalogo[]>([]);
  readonly eventos = signal<readonly EventoGeo[]>([]);

  // Vista
  /** En pantallas estrechas el panel cubre el mapa: empieza cerrado y se cierra al elegir un buque o punto. */
  private readonly estrecho = typeof matchMedia === 'function' && matchMedia('(max-width: 900px)').matches;
  /** Portátiles y pantallas medianas: leyenda plegada y fichas más compactas. */
  private readonly medio = typeof matchMedia === 'function' && matchMedia('(max-width: 1280px)').matches;
  readonly panelAbierto = signal(!this.estrecho);
  /** Gerencia entra a supervisar la flota; Administración, a gestionar puntos y geocercas. */
  readonly pestana = signal<'flota' | 'puntos' | 'eventos'>(this.modo === 'admin' ? 'puntos' : 'flota');
  readonly filtroTipo = signal<TipoPunto | 'todos'>('todos');
  readonly filtroEventos = signal<FiltroEvento>('todos');
  readonly capas = signal<Record<CapaMapa, boolean>>({ geocercas: true, rutas: true, estelas: true, puntos: true, calor: false });
  readonly modoCalor = signal<ModoCalor>(this.modo === 'admin' ? 'actividad' : 'incidencias');
  readonly infoCalor = signal<{ reales: number; respaldo: boolean } | null>(null);
  readonly leyendaAbierta = signal(!this.medio);
  readonly simuladorAbierto = signal(this.modo === 'gerente');
  /** Desvíos registrados en las últimas 24 h (indicador de Gerencia). */
  readonly desviosRecientes = signal(0);

  // Herramientas: dibujo, enfoque y simulación de carga
  readonly dibujando = signal<TipoFigura | null>(null);
  /** Trazo en curso: el centro de una figura regular o los vértices del polígono libre. */
  readonly trazo = signal<readonly Coordenada[]>([]);
  readonly figuras = signal<readonly Figura[]>(leerFiguras());
  readonly figuraActiva = signal<string | null>(null);
  readonly vistaPrevia = signal('');
  /** Radio de la figura regular en curso (km); lo fija el puntero o el campo «Radio». */
  readonly radioTrazo = signal(0);
  readonly errorDibujo = signal('');
  readonly enfoque = signal(false);
  readonly carga = signal<NivelCarga>('normal');
  readonly fps = signal(0);
  readonly busqueda = signal('');
  readonly filtro = signal<EstadoMapa | 'todos'>('todos');
  readonly base = signal<Base>('claro');
  readonly nautica = signal(false);
  readonly tresD = signal(false);
  readonly midiendo = signal(false);
  readonly medida = signal<readonly Coordenada[]>([]);
  readonly editando = signal(false);
  readonly seguir = signal(true);
  readonly seleccion = signal<{ tipo: 'buque' | 'punto'; id: string } | null>(null);
  readonly borrador = signal<(BorradorPunto & { id: string | null }) | null>(null);
  readonly guardando = signal(false);
  readonly errorFormulario = signal('');
  readonly avisos = signal<readonly Aviso[]>([]);

  // Simulador
  readonly reproduciendo = signal(false);
  readonly velocidad = signal<Velocidad>(1);
  readonly horasSimuladas = signal(0);
  private readonly inicio = Date.now();

  private mapa?: MapaGl;
  private listo = false;
  private reloj?: ReturnType<typeof setInterval>;
  private marcadoresBuque = new Map<string, Marker>();
  private marcadoresPunto = new Map<string, Marker>();
  private marcadorBorrador?: Marker;
  private etiquetaMedida?: Marker;
  private marcadorEvento?: Marker;
  private popupEvento?: Popup;
  private temporizadorEvento?: ReturnType<typeof setTimeout>;
  private siguienteAviso = 0;
  private datosCalor: DatosCalorApi | null = null;
  private calorCargado = false;
  private ultimoCalor = 0;
  private etiquetasPendientes = false;
  private marcadoresMedida: Marker[] = [];
  private marcadoresFigura = new Map<string, Marker>();
  private arrastrando = false;
  private numeroFigura = this.figuras().reduce((maximo, figura) => Math.max(maximo, Number(figura.nombre.split(' ').pop()) || 0), 0);
  private flotaVirtual: BuqueVirtual[] = [];
  private rutasVirtuales: RutaPrecalculada[] = [];
  private posicionesVirtuales: Coordenada[] = [];
  private cuadroFps = 0;
  private panelAntesDeEnfoque = true;

  readonly tiposPermitidos = computed<readonly TipoPunto[]>(() => this.esAdmin() ? tiposPunto : tiposGerencia);

  readonly lista = computed(() => {
    this.version();
    const texto = this.busqueda().trim().toLowerCase();
    const filtro = this.filtro();
    return this.buques
      .filter(buque => filtro === 'todos' || buque.estado === filtro)
      .filter(buque => !texto || [buque.viaje.buque, buque.viaje.codigo, buque.viaje.origen, buque.viaje.destino, buque.viaje.imo]
        .some(valor => valor.toLowerCase().includes(texto)))
      .sort((a, b) => this.modo === 'gerente' ? gravedad[a.estado] - gravedad[b.estado] : 0)
      .map(buque => this.resumen(buque));
  });

  /** Buques que requieren atención: Gerencia los ve primero en la lista y en los indicadores. */
  readonly requierenAtencion = computed(() => this.conteos().demorado + this.conteos().desviado);

  readonly conteos = computed(() => {
    this.version();
    const conteo: Record<EstadoMapa | 'todos', number> = { todos: this.buques.length, transito: 0, puerto: 0, demorado: 0, desviado: 0 };
    for (const buque of this.buques) conteo[buque.estado]++;
    return conteo;
  });

  readonly puntosFiltrados = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const tipo = this.filtroTipo();
    return this.puntos()
      .filter(punto => tipo === 'todos' || punto.tipo === tipo)
      .filter(punto => !texto || `${punto.nombre} ${punto.codigo ?? ''} ${etiquetasTipo[punto.tipo]}`.toLowerCase().includes(texto));
  });

  readonly etiquetaFiltroTipo = computed(() => {
    const tipo = this.filtroTipo();
    return tipo === 'todos' ? '' : etiquetasTipo[tipo];
  });

  readonly conteoTipos = computed(() => {
    const conteo: Record<TipoPunto, number> = { puerto: 0, waypoint: 0, control: 0, alerta: 0 };
    for (const punto of this.puntos()) conteo[punto.tipo]++;
    return conteo;
  });

  readonly buqueSeleccionado = computed(() => {
    this.version();
    const actual = this.seleccion();
    const buque = actual?.tipo === 'buque' ? this.buques.find(item => item.viaje.id === actual.id) : undefined;
    return buque ? this.telemetria(buque) : null;
  });

  readonly puntoSeleccionado = computed(() => {
    const actual = this.seleccion();
    return actual?.tipo === 'punto' ? this.puntos().find(punto => punto.id === actual.id) ?? null : null;
  });

  readonly puedeEditarSeleccion = computed(() => {
    const punto = this.puntoSeleccionado();
    return !punto || this.tiposPermitidos().includes(punto.tipo);
  });

  readonly relojSimulado = computed(() => fechaHora.format(this.inicio + this.horasSimuladas() * 3_600_000));
  readonly medicion = computed(() => tramosMedicion(this.medida()));
  readonly medidaTexto = computed(() => {
    if (this.medida().length < 2) return '';
    const km = this.medicion().totalKm;
    return `${entero.format(km)} km · ${entero.format(kmAMillas(km))} nm`;
  });
  readonly herramientaAbierta = computed(() => this.midiendo() || this.dibujando() !== null);
  readonly totalVirtuales = computed(() => nivelesCarga[this.carga()].buques);

  /** Ficha del punto seleccionado con su imagen y, si tiene zona poligonal, su área y perímetro. */
  readonly vistaPunto = computed(() => {
    const punto = this.puntoSeleccionado();
    if (!punto) return null;
    const zona = punto.zona ? medirAnillo(punto.zona) : null;
    return {
      imagen: imagenDe(punto),
      zona: zona ? `Polígono · ${formatoArea(zona.areaKm2)} · perímetro ${formatoKm(zona.perimetroKm)}` : null,
    };
  });

  readonly zonaBorrador = computed(() => {
    const zona = this.borrador()?.zona;
    if (!zona) return '';
    const { areaKm2, perimetroKm } = medirAnillo(zona);
    return `${zona.length - 1} vértices · ${formatoArea(areaKm2)} · perímetro ${formatoKm(perimetroKm)}`;
  });

  constructor() {
    const destruir = inject(DestroyRef);
    destruir.onDestroy(() => {
      this.vida.abort();
      clearInterval(this.reloj);
      clearTimeout(this.temporizadorEvento);
      cancelAnimationFrame(this.cuadroFps);
      if (document.fullscreenElement === this.host.nativeElement) void document.exitFullscreen().catch(() => undefined);
      this.mapa?.remove();
      this.mapa = undefined;
    });
    afterNextRender(() => this.crearMapa());
    void this.cargar();
  }

  // ---------- Carga ----------

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    const signal = this.vida.signal;
    try {
      const [puntos, flota, catalogo, eventos] = await Promise.all([
        this.geo.puntos(signal), this.geo.flota(signal), this.geo.catalogo(signal), this.geo.eventos(signal),
      ]);
      if (signal.aborted) return;
      this.puntos.set(puntos.puntos);
      this.catalogo.set(catalogo);
      this.eventos.set(eventos);
      this.enLinea.set(puntos.enLinea && flota.enLinea);
      this.flotaDemo.set(flota.viajes.some(viaje => viaje.demo));
      this.contenedores = flota.contenedores;
      this.buques = flota.viajes.map(viaje => this.nuevoBuque(viaje));
      this.version.update(v => v + 1);
      this.dibujarTodo(true);
      void this.contarDesviosRecientes();
    } catch (error) {
      if (!signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No se pudo cargar el mapa.');
    } finally {
      this.cargando.set(false);
    }
  }

  private nuevoBuque(viaje: ViajeMapa): Buque {
    const totalKm = largoKm(viaje.ruta);
    const buque: Buque = {
      viaje, totalKm, recorridoKm: totalKm * viaje.avanceInicial, coord: viaje.ruta[0], rumbo: 0, desvioLateral: 0,
      estado: 'transito', geocercas: new Set(), ultimoReporte: 0,
    };
    this.ubicar(buque);
    // Las geocercas en las que ya está al cargar no generan alerta: solo los cruces durante la simulación.
    buque.geocercas = new Set(this.puntos().filter(punto => this.dentroDe(punto, buque.coord)).map(p => p.id));
    return buque;
  }

  private ubicar(buque: Buque): void {
    const { coord, rumbo } = posicionEn(buque.viaje.ruta, buque.recorridoKm);
    buque.rumbo = rumbo;
    buque.coord = buque.desvioLateral ? desplazar(coord, (rumbo + 90) % 360, buque.desvioLateral) : coord;
    buque.estado = this.estadoDe(buque);
  }

  private estadoDe(buque: Buque): EstadoMapa {
    if (buque.desvioLateral && desvioKm(buque.viaje.ruta, buque.coord) > umbralDesvioKm) return 'desviado';
    if (buque.viaje.estadoViaje === 'finalizado' || buque.viaje.estadoViaje === 'programado' || buque.recorridoKm >= buque.totalKm - 0.5) return 'puerto';
    return buque.viaje.estadoViaje === 'retrasado' ? 'demorado' : 'transito';
  }

  private enMovimiento(buque: Buque): boolean {
    return buque.estado !== 'puerto';
  }

  private resumen(buque: Buque) {
    const avance = buque.totalKm ? buque.recorridoKm / buque.totalKm : 1;
    return {
      id: buque.viaje.id, nombre: buque.viaje.buque, codigo: buque.viaje.codigo, origen: buque.viaje.origen, destino: buque.viaje.destino,
      estado: buque.estado, avance: Math.round(avance * 100), velocidad: this.enMovimiento(buque) ? buque.viaje.velocidadNudos : 0,
      demo: buque.viaje.demo,
    };
  }

  private telemetria(buque: Buque) {
    const restante = Math.max(0, buque.totalKm - buque.recorridoKm);
    const velocidad = this.enMovimiento(buque) ? buque.viaje.velocidadNudos : 0;
    const horas = etaHoras(restante, velocidad);
    const ahora = this.inicio + this.horasSimuladas() * 3_600_000;
    const cercana = geocercaCercana(this.puntos(), buque.coord);
    const contenedores = this.contenedores.get(buque.viaje.id) ?? [];
    return {
      ...this.resumen(buque),
      viaje: buque.viaje,
      velocidad,
      rumbo: Math.round(buque.rumbo),
      coordenadas: coordTexto(buque.coord),
      restante: `${entero.format(restante)} km · ${entero.format(kmAMillas(restante))} mn`,
      eta: buque.estado === 'puerto' && restante < 1 ? 'En destino'
        : horas === null ? 'Sin estimar (detenido)' : `${fechaHora.format(ahora + horas * 3_600_000)} · en ${horasTexto(horas)}`,
      desviado: buque.desvioLateral > 0,
      cercana: cercana ? `${cercana.punto.nombre} · ${entero.format(cercana.km)} km` : '—',
      contenedores,
      totalContenedores: Math.max(buque.viaje.contenedores, contenedores.length),
    };
  }

  // ---------- Mapa ----------

  private crearMapa(): void {
    // El worker se publica como asset (ver angular.json): así funciona igual con el servidor de desarrollo y en producción.
    setWorkerUrl(new URL('assets/maplibre/maplibre-gl-worker.mjs', document.baseURI).href);
    const mapa = new MapaGl({
      container: this.contenedorMapa().nativeElement,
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
    mapa.on('load', () => {
      this.agregarCapas(mapa);
      this.listo = true;
      this.dibujarTodo(true);
    });
    mapa.on('click', event => this.clicEnMapa(event));
    mapa.on('pitchend', () => this.tresD.set(mapa.getPitch() > 5));
    mapa.on('move', () => this.programarEtiquetas());
    mapa.on('mousemove', evento => this.moverPuntero([evento.lngLat.lng, evento.lngLat.lat]));
    mapa.on('mousedown', evento => this.iniciarArrastre(evento));
    mapa.on('mouseup', evento => this.terminarArrastre(evento));
    mapa.on('dblclick', evento => {
      if (this.dibujando() !== 'poligono') return;
      evento.preventDefault();
      this.cerrarPoligono();
    });
    mapa.on('error', () => undefined);
    // El panel lateral cambia el ancho del lienzo: MapLibre debe recalcular su tamaño.
    const observador = new ResizeObserver(() => mapa.resize());
    observador.observe(this.contenedorMapa().nativeElement);
    this.vida.signal.addEventListener('abort', () => observador.disconnect());
  }

  private agregarCapas(mapa: MapaGl): void {
    const fuente = (id: string) => mapa.addSource(id, { type: 'geojson', data: vacio });
    for (const id of ['calor', 'geocercas', 'figuras', 'catalogo', 'rutas', 'estelas', 'flota-virtual', 'ruta-activa', 'dibujo', 'medicion']) fuente(id);
    this.agregarFlecha(mapa);
    const visible = (capa: Exclude<CapaMapa, 'puntos'>) => ({ visibility: this.capas()[capa] ? 'visible' as const : 'none' as const });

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
    // Rutas pendientes: borde claro + trazo discontinuo oscuro, se leen igual sobre el mapa claro y sobre satélite.
    mapa.addLayer({
      id: 'rutas-borde', type: 'line', source: 'rutas', layout: { ...visible('rutas'), 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': porZoom(3, 4.6, 7), 'line-opacity': 0.7 },
    });
    mapa.addLayer({
      id: 'rutas-pendientes', type: 'line', source: 'rutas', layout: { ...visible('rutas'), 'line-join': 'round' },
      paint: { 'line-color': '#334155', 'line-width': porZoom(1.3, 2, 3.2), 'line-opacity': 0.85, 'line-dasharray': [2.2, 1.8] },
    });
    // Tramo recorrido: continuo, más grueso y del color del estado del buque.
    mapa.addLayer({
      id: 'estelas-borde', type: 'line', source: 'estelas', layout: { ...visible('estelas'), 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': porZoom(4.4, 6.4, 10), 'line-opacity': 0.9 },
    });
    mapa.addLayer({
      id: 'estelas', type: 'line', source: 'estelas', layout: { ...visible('estelas'), 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': porZoom(2.4, 3.8, 6), 'line-opacity': 0.95 },
    });
    // Simulación de carga: miles de buques en una sola capa de círculos (GPU), sin marcadores HTML.
    mapa.addLayer({
      id: 'flota-virtual', type: 'circle', source: 'flota-virtual',
      paint: {
        'circle-radius': porZoom(1.8, 3, 5), 'circle-color': '#0a6c8c', 'circle-opacity': 0.78,
        'circle-stroke-color': '#ffffff', 'circle-stroke-width': porZoom(0.4, 0.8, 1.2),
      },
    });
    // Buque seleccionado: halo, recorrido sólido, pendiente discontinuo y flechas de sentido, en el azul de la marca.
    mapa.addLayer({
      id: 'ruta-activa-halo', type: 'line', source: 'ruta-activa', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#005cff', 'line-width': porZoom(10, 14, 20), 'line-opacity': 0.16, 'line-blur': 3 },
    });
    mapa.addLayer({
      id: 'ruta-activa-borde', type: 'line', source: 'ruta-activa', layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': porZoom(5.5, 7.5, 11) },
    });
    mapa.addLayer({
      id: 'ruta-activa-recorrido', type: 'line', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'recorrido'],
      layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#005cff', 'line-width': porZoom(3.2, 4.6, 7) },
    });
    mapa.addLayer({
      id: 'ruta-activa-pendiente', type: 'line', source: 'ruta-activa', filter: ['==', ['get', 'tramo'], 'pendiente'],
      layout: { 'line-join': 'round' }, paint: { 'line-color': '#005cff', 'line-width': porZoom(2.6, 3.6, 5.4), 'line-dasharray': [1.6, 1.2] },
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
      layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': '#1c2a3e', 'line-width': 2.6 },
    });
    mapa.addLayer({
      id: 'medicion-guia', type: 'line', source: 'medicion', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['get', 'guia']],
      paint: { 'line-color': '#1c2a3e', 'line-width': 1.6, 'line-opacity': 0.7, 'line-dasharray': [1.5, 1.5] },
    });
    mapa.addLayer({
      id: 'medicion-vertices', type: 'circle', source: 'medicion', filter: ['==', ['geometry-type'], 'Point'],
      paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#1c2a3e', 'circle-stroke-width': 2.2 },
    });
    mapa.on('click', 'flota-virtual', event => {
      const rasgo = event.features?.[0];
      if (!rasgo || this.herramientaAbierta() || this.editando()) return;
      const props = rasgo.properties as { id: number; nudos: number };
      new Popup({ closeButton: false, offset: 8, className: 'geo-popup' }).setLngLat(event.lngLat)
        .setHTML(`<strong>Buque virtual #${props.id + 1}</strong><span>${props.nudos} kn · simulación de carga</span>`).addTo(mapa);
    });
    mapa.on('mouseenter', 'catalogo', () => { mapa.getCanvas().style.cursor = 'pointer'; });
    mapa.on('mouseleave', 'catalogo', () => { mapa.getCanvas().style.cursor = this.cursor(); });
    mapa.on('click', 'catalogo', event => {
      const rasgo = event.features?.[0];
      if (!rasgo || this.editando() || this.midiendo()) return;
      const props = rasgo.properties as { nombre: string; pais: string };
      new Popup({ closeButton: false, offset: 8, className: 'geo-popup' }).setLngLat(event.lngLat)
        .setHTML(`<strong>${this.escapar(props.nombre)}</strong><span>${this.escapar(props.pais)} · catálogo de puertos</span>`).addTo(mapa);
    });
  }

  /** Chevron blanco con borde azul para marcar el sentido de la ruta seleccionada (sin fuentes externas). */
  private agregarFlecha(mapa: MapaGl): void {
    const lado = 40;
    const lienzo = document.createElement('canvas');
    lienzo.width = lado;
    lienzo.height = lado;
    const ctx = lienzo.getContext('2d');
    if (!ctx) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(14, 10);
    ctx.lineTo(26, 20);
    ctx.lineTo(14, 30);
    ctx.strokeStyle = '#005cff';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.stroke();
    mapa.addImage('geo-flecha', ctx.getImageData(0, 0, lado, lado), { pixelRatio: 2 });
  }

  private escapar(texto: string): string {
    return texto.replace(/[&<>"']/gu, caracter => `&#${caracter.charCodeAt(0)};`);
  }

  private fuente(id: string): GeoJSONSource | undefined {
    return this.listo ? this.mapa?.getSource<GeoJSONSource>(id) : undefined;
  }

  private dibujarTodo(encuadrar = false): void {
    if (!this.mapa || !this.listo) return;
    this.dibujarPuntos();
    this.dibujarCatalogo();
    this.dibujarFlota();
    this.dibujarFiguras();
    this.aplicarCapas();
    if (this.capas().calor) this.actualizarCalor();
    if (encuadrar) this.mapa.fitBounds(vistaCorredor, { padding: { top: 70, bottom: 90, left: 40, right: 60 }, duration: 0 });
  }

  private dibujarCatalogo(): void {
    this.fuente('catalogo')?.setData({
      type: 'FeatureCollection',
      features: this.catalogo().map(puerto => ({ type: 'Feature', properties: { nombre: puerto.nombre, pais: puerto.pais }, geometry: { type: 'Point', coordinates: [puerto.lng, puerto.lat] } })),
    });
  }

  private dibujarGeocercas(): void {
    const borrador = this.borrador();
    const forma = (centro: Coordenada, radioKm: number, zona: Coordenada[] | null | undefined): Feature<Geometry> =>
      zona ? { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [zona] } } : poligonoGeocerca(centro, radioKm);
    const visibles = this.puntos().filter(punto => (punto.radioKm > 0 || punto.zona) && punto.id !== borrador?.id);
    const rasgos = visibles.map(punto => ({
      ...forma([punto.lng, punto.lat], punto.radioKm, punto.zona),
      properties: { color: coloresTipo[punto.tipo], opacidad: punto.tipo === 'alerta' ? 0.16 : 0.1 },
    }));
    if (borrador && (borrador.radioKm > 0 || borrador.zona) && Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) {
      rasgos.push({ ...forma([borrador.lng, borrador.lat], borrador.radioKm, borrador.zona), properties: { color: coloresTipo[borrador.tipo], opacidad: 0.22 } });
    }
    this.fuente('geocercas')?.setData({ type: 'FeatureCollection', features: rasgos });
  }

  private dibujarPuntos(): void {
    const mapa = this.mapa;
    if (!mapa) return;
    this.dibujarGeocercas();
    const vigentes = new Set(this.puntos().map(punto => punto.id));
    for (const [id, marcador] of this.marcadoresPunto) {
      if (!vigentes.has(id)) { marcador.remove(); this.marcadoresPunto.delete(id); }
    }
    for (const punto of this.puntos()) {
      const marcador = this.marcadoresPunto.get(punto.id) ?? this.crearMarcadorPunto(mapa, punto);
      const elemento = marcador.getElement();
      const arrastrable = this.editando() && this.tiposPermitidos().includes(punto.tipo);
      clases(elemento, ['geo-pin', `geo-pin-${punto.tipo}`, this.seleccion()?.id === punto.id && 'activo', !!punto.local && 'local', arrastrable && 'geo-arrastrable']);
      elemento.setAttribute('aria-label', `${etiquetasTipo[punto.tipo]}: ${punto.nombre}`);
      elemento.innerHTML = `<span class="geo-pin-cabeza"><b>${punto.tipo === 'puerto' ? '⚓' : punto.tipo === 'alerta' ? '!' : punto.tipo === 'control' ? '◆' : '•'}</b></span><span class="geo-pin-nombre">${this.escapar(punto.codigo ?? punto.nombre)}</span>`;
      elemento.style.display = this.capas().puntos ? '' : 'none';
      marcador.setLngLat([punto.lng, punto.lat]);
      marcador.setDraggable(arrastrable);
    }
    this.programarEtiquetas();
  }

  private programarEtiquetas(): void {
    if (this.etiquetasPendientes) return;
    this.etiquetasPendientes = true;
    requestAnimationFrame(() => {
      this.etiquetasPendientes = false;
      this.ajustarEtiquetas();
    });
  }

  /**
   * Nombres de puntos sin solaparse: cada tipo aparece desde un zoom y, si dos etiquetas chocan en pantalla,
   * se queda la de mayor prioridad (seleccionado, puerto, control, alerta, waypoint).
   */
  private ajustarEtiquetas(): void {
    const mapa = this.mapa;
    if (!mapa) return;
    const zoom = mapa.getZoom();
    const seleccionado = this.seleccion()?.id ?? this.borrador()?.id ?? null;
    const ocupadas: { x1: number; x2: number; y1: number; y2: number }[] = [];
    const orden = [...this.puntos()].sort((a, b) =>
      Number(b.id === seleccionado) - Number(a.id === seleccionado) || prioridadTipo[a.tipo] - prioridadTipo[b.tipo]);
    for (const punto of orden) {
      const elemento = this.marcadoresPunto.get(punto.id)?.getElement();
      if (!elemento) continue;
      let visible = punto.id === seleccionado || zoom >= zoomEtiqueta[punto.tipo];
      if (visible) {
        const { x, y } = mapa.project([punto.lng, punto.lat]);
        const mitad = Math.max(16, 8 + (punto.codigo ?? punto.nombre).length * 3.4);
        const caja = { x1: x - mitad, x2: x + mitad, y1: y - 52, y2: y + 2 };
        const choca = ocupadas.some(otra => caja.x1 < otra.x2 && caja.x2 > otra.x1 && caja.y1 < otra.y2 && caja.y2 > otra.y1);
        if (choca && punto.id !== seleccionado) visible = false;
        else ocupadas.push(caja);
      }
      elemento.classList.toggle('sin-etiqueta', !visible);
    }
    // Etiquetas de figuras: la activa primero; si chocan con un nombre de punto o con otra figura, se ocultan.
    const activa = this.figuraActiva();
    const figuras = [...this.figuras()].sort((a, b) => Number(b.id === activa) - Number(a.id === activa));
    for (const figura of figuras) {
      const elemento = this.marcadoresFigura.get(figura.id)?.getElement();
      if (!elemento) continue;
      const { x, y } = mapa.project(anclaEtiqueta(figura.anillo));
      const mitad = elemento.offsetWidth / 2 + 4;
      const caja = { x1: x - mitad, x2: x + mitad, y1: y + separacionEtiquetaPx - 2, y2: y + separacionEtiquetaPx + elemento.offsetHeight + 2 };
      const choca = ocupadas.some(otra => caja.x1 < otra.x2 && caja.x2 > otra.x1 && caja.y1 < otra.y2 && caja.y2 > otra.y1);
      elemento.classList.toggle('oculta', choca && figura.id !== activa);
      if (!choca || figura.id === activa) ocupadas.push(caja);
    }
  }

  private crearMarcadorPunto(mapa: MapaGl, punto: GeoPunto): Marker {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.addEventListener('click', evento => { evento.stopPropagation(); this.seleccionarPunto(punto.id); });
    const marcador = new Marker({ element: elemento, anchor: 'bottom' }).setLngLat([punto.lng, punto.lat]).addTo(mapa);
    marcador.on('dragend', () => void this.moverPunto(punto.id, marcador.getLngLat()));
    this.marcadoresPunto.set(punto.id, marcador);
    return marcador;
  }

  private dibujarFlota(): void {
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    const seleccionado = this.seleccion()?.tipo === 'buque' ? this.seleccion()!.id : null;
    const rutas: FeatureCollection = { type: 'FeatureCollection', features: [] };
    const estelas: FeatureCollection = { type: 'FeatureCollection', features: [] };
    for (const buque of this.buques) {
      const { recorrido, proyectado } = tramos(buque.viaje.ruta, buque.recorridoKm);
      if (proyectado.length > 1) rutas.features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: proyectado } });
      if (recorrido.length > 1) {
        // La estela termina en la posición real (incluido el desvío) para que no quede despegada del buque.
        const estela: Geometry = { type: 'LineString', coordinates: buque.desvioLateral ? [...recorrido, buque.coord] : recorrido };
        estelas.features.push({ type: 'Feature', properties: { color: coloresEstado[buque.estado] }, geometry: estela });
      }
      this.marcarBuque(mapa, buque, buque.viaje.id === seleccionado);
    }
    this.fuente('rutas')?.setData(rutas);
    this.fuente('estelas')?.setData(estelas);
    const activo = seleccionado ? this.buques.find(buque => buque.viaje.id === seleccionado) : undefined;
    const rasgosActivos: Feature<LineString, { tramo: 'recorrido' | 'pendiente' }>[] = [];
    if (activo) {
      const { recorrido, proyectado } = tramos(activo.viaje.ruta, activo.recorridoKm);
      if (recorrido.length > 1) {
        const coordenadas = activo.desvioLateral ? [...recorrido, activo.coord] : recorrido;
        rasgosActivos.push({ type: 'Feature', properties: { tramo: 'recorrido' }, geometry: { type: 'LineString', coordinates: coordenadas } });
      }
      if (proyectado.length > 1) rasgosActivos.push({ type: 'Feature', properties: { tramo: 'pendiente' }, geometry: { type: 'LineString', coordinates: proyectado } });
    }
    this.fuente('ruta-activa')?.setData({ type: 'FeatureCollection', features: rasgosActivos });
    // Con un buque seleccionado, el resto de rutas pasa a segundo plano.
    mapa.setPaintProperty('rutas-pendientes', 'line-opacity', activo ? 0.35 : 0.85);
    mapa.setPaintProperty('estelas', 'line-opacity', activo ? 0.45 : 0.95);
  }

  private marcarBuque(mapa: MapaGl, buque: Buque, activo: boolean): void {
    const marcador = this.marcadoresBuque.get(buque.viaje.id) ?? this.crearMarcadorBuque(mapa, buque);
    const elemento = marcador.getElement();
    clases(elemento, ['geo-buque', `estado-${buque.estado}`, activo && 'activo']);
    elemento.setAttribute('aria-label', `${buque.viaje.buque}, ${etiquetasEstado[buque.estado]}`);
    elemento.title = `${buque.viaje.buque} · ${etiquetasEstado[buque.estado]}`;
    marcador.setLngLat(buque.coord).setRotation(buque.rumbo);
  }

  private crearMarcadorBuque(mapa: MapaGl, buque: Buque): Marker {
    const elemento = document.createElement('button');
    elemento.type = 'button';
    elemento.innerHTML = siluetaBuque;
    elemento.addEventListener('click', evento => { evento.stopPropagation(); this.seleccionarBuque(buque.viaje.id); });
    const marcador = new Marker({ element: elemento, rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(buque.coord).addTo(mapa);
    this.marcadoresBuque.set(buque.viaje.id, marcador);
    return marcador;
  }

  private cursor(): string {
    return this.editando() || this.midiendo() || this.dibujando() ? 'crosshair' : '';
  }

  private actualizarCursor(): void {
    if (this.mapa) this.mapa.getCanvas().style.cursor = this.cursor();
  }

  // ---------- Barra de herramientas ----------

  cambiarBase(base: Base): void {
    this.base.set(base);
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    const capas: Record<Base, readonly string[]> = { claro: ['base-claro', 'base-claro-etiquetas'], estandar: ['base-calles'], satelital: ['base-esri', 'base-esri-etiquetas'] };
    for (const [clave, ids] of Object.entries(capas)) {
      for (const id of ids) mapa.setLayoutProperty(id, 'visibility', clave === base ? 'visible' : 'none');
    }
  }

  // ---------- Capas y mapa de calor ----------

  alternarCapa(capa: CapaMapa): void {
    this.capas.update(actual => ({ ...actual, [capa]: !actual[capa] }));
    this.aplicarCapas();
    if (capa === 'calor' && this.capas().calor) void this.cargarCalor();
  }

  cambiarModoCalor(modo: ModoCalor): void {
    this.modoCalor.set(modo);
    this.actualizarCalor();
  }

  private aplicarCapas(): void {
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    const capas = this.capas();
    for (const [grupo, ids] of Object.entries(capasDeGrupo) as [Exclude<CapaMapa, 'puntos'>, readonly string[]][]) {
      for (const id of ids) mapa.setLayoutProperty(id, 'visibility', capas[grupo] ? 'visible' : 'none');
    }
    mapa.setLayoutProperty('catalogo', 'visibility', capas.puntos ? 'visible' : 'none');
    for (const marcador of this.marcadoresPunto.values()) marcador.getElement().style.display = capas.puntos ? '' : 'none';
  }

  /** Pide a la API los eventos agregados (una vez; se refresca con cada evento nuevo) y redibuja la capa. */
  private async cargarCalor(forzar = false): Promise<void> {
    if (!this.calorCargado || forzar) {
      this.calorCargado = true;
      this.datosCalor = await this.geo.calor(this.vida.signal);
    }
    this.actualizarCalor();
  }

  private actualizarCalor(): void {
    if (!this.capas().calor) return;
    this.ultimoCalor = Date.now();
    const capa = construirCalor(this.modoCalor(), {
      api: this.datosCalor,
      eventos: this.eventos(),
      buques: this.buques.map(buque => ({ coord: buque.coord, estado: buque.estado, ruta: buque.viaje.ruta })),
      puntos: this.puntos(),
      catalogo: this.catalogo(),
      virtuales: this.posicionesVirtuales,
    });
    this.infoCalor.set({ reales: capa.reales, respaldo: capa.respaldo });
    this.fuente('calor')?.setData(capa.datos);
  }

  alternarNautica(): void {
    this.nautica.update(valor => !valor);
    if (this.listo) this.mapa?.setLayoutProperty('carta-nautica', 'visibility', this.nautica() ? 'visible' : 'none');
    if (this.nautica()) this.avisar('Carta náutica activa', 'Las balizas y boyas de OpenSeaMap aparecen al acercar el mapa (zoom 9 o más).', 'info');
  }

  alternar3D(): void {
    const tres = !this.tresD();
    this.tresD.set(tres);
    this.mapa?.easeTo({ pitch: tres ? 55 : 0, bearing: tres ? -18 : 0, duration: 900 });
  }

  alternarMedicion(): void {
    this.midiendo.update(valor => !valor);
    this.editando.set(false);
    if (this.dibujando()) this.salirDibujo();
    if (this.midiendo()) this.leyendaAbierta.set(false);
    this.limpiarMedicion();
    this.actualizarCursor();
    this.dibujarPuntos();
  }

  alternarEdicion(): void {
    this.editando.update(valor => !valor);
    this.midiendo.set(false);
    if (this.dibujando()) this.salirDibujo();
    this.limpiarMedicion();
    if (!this.editando()) this.cancelarBorrador();
    this.actualizarCursor();
    this.dibujarPuntos();
    if (this.editando()) this.avisar('Modo edición', 'Haz clic en el mapa para colocar un punto; arrastra los existentes para moverlos.', 'info');
  }

  recentrar(): void {
    this.mapa?.fitBounds(vistaCorredor, { padding: { top: 70, bottom: 90, left: 40, right: 60 }, bearing: 0, pitch: this.mapa.getPitch(), duration: 900 });
  }

  limpiarMedicion(): void {
    this.medida.set([]);
    this.dibujarMedicion();
  }

  deshacerMedida(): void {
    this.medida.update(lista => lista.slice(0, -1));
    this.dibujarMedicion();
  }

  /** Línea, vértices y etiquetas con la distancia acumulada; la guía une el último punto con el puntero. */
  private dibujarMedicion(puntero?: Coordenada): void {
    const puntos = this.medida();
    const rasgos: Feature<Geometry, { guia: boolean }>[] = puntos.map(coord => ({ type: 'Feature', properties: { guia: false }, geometry: { type: 'Point', coordinates: coord } }));
    if (puntos.length > 1) rasgos.push({ type: 'Feature', properties: { guia: false }, geometry: { type: 'LineString', coordinates: [...puntos] } });
    if (puntero && puntos.length && this.midiendo()) {
      rasgos.push({ type: 'Feature', properties: { guia: true }, geometry: { type: 'LineString', coordinates: [puntos[puntos.length - 1], puntero] } });
    }
    this.fuente('medicion')?.setData({ type: 'FeatureCollection', features: rasgos });
    if (puntero) return;
    for (const marcador of this.marcadoresMedida) marcador.remove();
    this.marcadoresMedida = [];
    const mapa = this.mapa;
    if (!mapa || puntos.length < 2) return;
    const { acumuladoKm } = this.medicion();
    puntos.forEach((coord, indice) => {
      if (indice === 0) return;
      const etiqueta = document.createElement('div');
      const ultimo = indice === puntos.length - 1;
      etiqueta.className = ultimo ? 'geo-medida geo-medida-total' : 'geo-medida';
      etiqueta.textContent = ultimo ? this.medidaTexto() : `${entero.format(acumuladoKm[indice])} km`;
      this.marcadoresMedida.push(new Marker({ element: etiqueta, anchor: 'bottom', offset: [0, -8] }).setLngLat(coord).addTo(mapa));
    });
  }

  private moverPuntero(coord: Coordenada): void {
    if (this.midiendo() && this.medida().length) this.dibujarMedicion(coord);
    else if (this.dibujando() && this.trazo().length) this.dibujarTrazo(coord);
  }

  private clicEnMapa(evento: MapMouseEvent): void {
    const coord: Coordenada = [evento.lngLat.lng, evento.lngLat.lat];
    if (this.dibujando()) {
      this.clicDibujo(coord);
      return;
    }
    if (this.midiendo()) {
      if (this.medida().length >= maxPuntosMedida) return;
      this.medida.update(lista => [...lista, coord]);
      this.dibujarMedicion();
      return;
    }
    if (this.editando()) {
      this.nuevoPunto(coord);
      return;
    }
    if (this.seleccion() && !this.borrador()) this.cerrarDetalle();
  }

  // ---------- Dibujo geográfico ----------

  alternarDibujo(): void {
    if (this.dibujando()) {
      this.salirDibujo();
      return;
    }
    this.midiendo.set(false);
    this.limpiarMedicion();
    if (this.editando()) this.alternarEdicion();
    this.leyendaAbierta.set(false);
    this.elegirFigura('circulo');
  }

  elegirFigura(tipo: TipoFigura): void {
    this.dibujando.set(tipo);
    this.cancelarTrazo();
    if (tipo === 'poligono') this.mapa?.doubleClickZoom.disable();
    else this.mapa?.doubleClickZoom.enable();
    this.actualizarCursor();
  }

  salirDibujo(): void {
    this.dibujando.set(null);
    this.cancelarTrazo();
    this.mapa?.doubleClickZoom.enable();
    this.actualizarCursor();
  }

  cancelarTrazo(): void {
    this.trazo.set([]);
    this.radioTrazo.set(0);
    this.soltarArrastre();
    this.vistaPrevia.set('');
    this.errorDibujo.set('');
    this.dibujarTrazo();
  }

  deshacerVertice(): void {
    this.trazo.update(lista => lista.slice(0, -1));
    this.errorDibujo.set('');
    this.dibujarTrazo();
  }

  /**
   * Figuras regulares con un solo punto: al pulsar se fija el centro y la figura crece con el puntero.
   * Si se arrastra, soltar la fija; si no, se sigue moviendo el puntero y un clic (o «Fijar figura») la confirma.
   */
  private iniciarArrastre(evento: MapMouseEvent): void {
    const tipo = this.dibujando();
    if (!tipo || tipo === 'poligono' || this.trazo().length || evento.originalEvent.button !== 0) return;
    this.trazo.set([[evento.lngLat.lng, evento.lngLat.lat]]);
    this.radioTrazo.set(0);
    this.arrastrando = true;
    this.mapa?.dragPan.disable();
    this.dibujarTrazo();
  }

  private terminarArrastre(evento: MapMouseEvent): void {
    if (!this.arrastrando) return;
    this.soltarArrastre();
    const centro = this.trazo()[0];
    if (!centro || !this.mapa) return;
    const inicio = this.mapa.project(centro);
    if (Math.hypot(inicio.x - evento.point.x, inicio.y - evento.point.y) >= arrastreMinimoPx) this.fijarFigura();
  }

  private soltarArrastre(): void {
    if (!this.arrastrando) return;
    this.arrastrando = false;
    this.mapa?.dragPan.enable();
  }

  /** Campo «Radio (km)»: ajusta la figura en curso sin mover el puntero. */
  cambiarRadio(valor: number): void {
    if (!Number.isFinite(valor) || valor <= 0) return;
    this.radioTrazo.set(Math.min(valor, 5000));
    this.dibujarTrazo();
  }

  fijarFigura(): void {
    const tipo = this.dibujando();
    const centro = this.trazo()[0];
    const radioKm = this.radioTrazo();
    if (!tipo || tipo === 'poligono' || !centro || radioKm < 0.1) return;
    this.agregarFigura(crearFigura(tipo, anilloRegular(tipo, centro, radioKm), ++this.numeroFigura, radioKm));
  }

  private clicDibujo(coord: Coordenada): void {
    const tipo = this.dibujando();
    if (!tipo) return;
    const trazo = this.trazo();
    if (tipo !== 'poligono') {
      // El centro ya lo puso `iniciarArrastre`; un clic sin arrastre solo cuenta si la figura ya tiene tamaño.
      if (!trazo.length) {
        this.trazo.set([coord]);
        this.dibujarTrazo();
      } else if (!this.arrastrando && this.radioTrazo() >= 0.1 && distanciaKm(trazo[0], coord) > 0) {
        this.radioTrazo.set(distanciaKm(trazo[0], coord));
        this.fijarFigura();
      }
      return;
    }
    if (trazo.length && this.mapa) {
      const actual = this.mapa.project(coord);
      const cerca = (vertice: Coordenada) => {
        const punto = this.mapa!.project(vertice);
        return Math.hypot(punto.x - actual.x, punto.y - actual.y) <= radioCierrePx;
      };
      if (trazo.length >= 3 && cerca(trazo[0])) {
        this.cerrarPoligono();
        return;
      }
      // Los clics del doble clic caen sobre el último vértice: no se repite (cruzaría los lados).
      if (cerca(trazo[trazo.length - 1])) return;
    }
    this.trazo.set([...trazo, coord]);
    this.errorDibujo.set('');
    this.dibujarTrazo();
  }

  cerrarPoligono(): void {
    const vertices = this.trazo();
    const problema = problemaPoligono(vertices);
    if (problema) {
      this.errorDibujo.set(problema);
      return;
    }
    this.agregarFigura(crearFigura('poligono', cerrarAnillo(vertices), ++this.numeroFigura));
  }

  /** Vista previa del trazo: la figura regular sigue al puntero; el polígono muestra sus vértices y el lado que se está trazando. */
  private dibujarTrazo(puntero?: Coordenada): void {
    const tipo = this.dibujando();
    const trazo = this.trazo();
    const rasgos: Feature<Geometry>[] = trazo.map(coord => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }));
    if (tipo && tipo !== 'poligono' && trazo.length) {
      if (puntero) this.radioTrazo.set(distanciaKm(trazo[0], puntero));
      const radioKm = this.radioTrazo();
      if (radioKm >= 0.1) {
        const anillo = anilloRegular(tipo, trazo[0], radioKm);
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [anillo] } });
        // Radio visible: del centro al primer vértice (el más al norte).
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [trazo[0], anillo[0]] } });
        this.vistaPrevia.set(`Área ${formatoArea(medirAnillo(anillo).areaKm2)} · perímetro ${formatoKm(medirAnillo(anillo).perimetroKm)}`);
      } else {
        this.vistaPrevia.set('');
      }
    } else if (tipo === 'poligono' && trazo.length) {
      const linea = puntero ? [...trazo, puntero] : [...trazo];
      if (linea.length > 1) rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: linea } });
      if (linea.length > 2) {
        const anillo = cerrarAnillo(linea);
        rasgos.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [anillo] } });
        this.vistaPrevia.set(`${trazo.length} vértices · área ${formatoArea(medirAnillo(anillo).areaKm2)}`);
      } else {
        this.vistaPrevia.set(`${trazo.length} ${trazo.length === 1 ? 'vértice' : 'vértices'}`);
      }
    }
    this.fuente('dibujo')?.setData({ type: 'FeatureCollection', features: rasgos });
  }

  private agregarFigura(figura: Figura): void {
    this.figuras.update(lista => [...lista, figura]);
    this.figuraActiva.set(figura.id);
    this.guardarFiguras();
    this.cancelarTrazo();
    this.dibujarFiguras();
  }

  seleccionarFigura(figura: Figura): void {
    this.figuraActiva.set(figura.id);
    this.dibujarFiguras();
    const limites = figura.anillo.reduce((caja, coord) => caja.extend(coord), new LngLatBounds(figura.anillo[0], figura.anillo[0]));
    this.mapa?.fitBounds(limites, { padding: 120, maxZoom: 9, duration: 800 });
  }

  eliminarFigura(id: string): void {
    this.figuras.update(lista => lista.filter(figura => figura.id !== id));
    if (this.figuraActiva() === id) this.figuraActiva.set(null);
    this.guardarFiguras();
    this.dibujarFiguras();
  }

  deshacerFigura(): void {
    const ultima = this.figuras().at(-1);
    if (ultima) this.eliminarFigura(ultima.id);
  }

  limpiarFiguras(): void {
    this.figuras.set([]);
    this.figuraActiva.set(null);
    this.numeroFigura = 0;
    this.guardarFiguras();
    this.dibujarFiguras();
  }

  /** Convierte la figura en un punto con geocerca: el círculo usa su radio; las demás, la zona poligonal. */
  usarComoGeocerca(figura: Figura): void {
    const circulo = figura.tipo === 'circulo';
    const zona = circulo ? null : normalizarAnillo(figura.anillo);
    if (!circulo && !zona) {
      this.errorDibujo.set('La figura cruza el antimeridiano (180°): dibújala a un solo lado para usarla como geocerca.');
      return;
    }
    const radioKm = Math.min(500, Math.round(figura.radioKm ?? 0));
    const tipo: TipoPunto = this.tiposPermitidos().includes('alerta') ? 'alerta' : this.tiposPermitidos()[0];
    this.salirDibujo();
    this.seleccion.set(null);
    this.errorFormulario.set('');
    this.borrador.set({
      id: null, nombre: figura.nombre, codigo: '', tipo, imagen: null, zona,
      lat: Number(figura.centro[1].toFixed(5)), lng: Number(envolver(figura.centro[0]).toFixed(5)), radioKm: circulo ? radioKm : 0,
      notas: `${etiquetasFigura[figura.tipo]} dibujado: ${formatoArea(figura.areaKm2)}, perímetro ${formatoKm(figura.perimetroKm)}.`,
    });
    if (circulo && (figura.radioKm ?? 0) > 500) this.errorFormulario.set('El radio máximo de una geocerca es 500 km: se ajustó a 500.');
    this.dibujarBorrador();
  }

  private guardarFiguras(): void {
    try {
      localStorage.setItem(claveFiguras, JSON.stringify(this.figuras()));
    } catch {
      // Sin almacenamiento (modo privado o cuota llena) las figuras siguen en pantalla durante la visita.
    }
  }

  private dibujarFiguras(): void {
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    const activa = this.figuraActiva();
    this.fuente('figuras')?.setData({
      type: 'FeatureCollection',
      features: this.figuras().map(figura => ({
        type: 'Feature', properties: { activa: figura.id === activa }, geometry: { type: 'Polygon', coordinates: [figura.anillo] },
      })),
    });
    const vigentes = new Set(this.figuras().map(figura => figura.id));
    for (const [id, marcador] of this.marcadoresFigura) {
      if (!vigentes.has(id)) { marcador.remove(); this.marcadoresFigura.delete(id); }
    }
    for (const figura of this.figuras()) {
      let marcador = this.marcadoresFigura.get(figura.id);
      if (!marcador) {
        const etiqueta = document.createElement('div');
        etiqueta.className = 'geo-figura-etiqueta';
        marcador = new Marker({ element: etiqueta, anchor: 'top', offset: [0, separacionEtiquetaPx] }).setLngLat(anclaEtiqueta(figura.anillo)).addTo(mapa);
        this.marcadoresFigura.set(figura.id, marcador);
      }
      const elemento = marcador.getElement();
      elemento.classList.toggle('activa', figura.id === activa);
      elemento.innerHTML = `<strong>${this.escapar(figura.nombre)}</strong><span>${formatoArea(figura.areaKm2)}</span>`;
    }
    this.programarEtiquetas();
  }

  // ---------- Enfoque (pantalla completa) ----------

  /** Mapa a pantalla completa sin el menú de la aplicación; el panel se pliega y se abre con un clic. */
  async alternarEnfoque(): Promise<void> {
    const activar = !this.enfoque();
    this.enfoque.set(activar);
    if (activar) {
      this.panelAntesDeEnfoque = this.panelAbierto();
      this.panelAbierto.set(false);
      const raiz = this.host.nativeElement;
      if (!document.fullscreenElement && typeof raiz.requestFullscreen === 'function') await raiz.requestFullscreen().catch(() => undefined);
    } else {
      this.panelAbierto.set(this.panelAntesDeEnfoque);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    }
  }

  @HostListener('document:fullscreenchange')
  alSalirDePantallaCompleta(): void {
    if (!document.fullscreenElement && this.enfoque()) {
      this.enfoque.set(false);
      this.panelAbierto.set(this.panelAntesDeEnfoque);
    }
  }

  /** Atajos: Esc cancela la herramienta (o sale del enfoque), Retroceso deshace el último punto y Enter cierra el polígono. */
  @HostListener('document:keydown', ['$event'])
  alPulsarTecla(evento: KeyboardEvent): void {
    const destino = evento.target as HTMLElement | null;
    if (destino?.closest('input, textarea, select')) return;
    if (evento.key === 'Escape') {
      if (this.dibujando() && this.trazo().length) this.cancelarTrazo();
      else if (this.dibujando()) this.salirDibujo();
      else if (this.midiendo()) this.alternarMedicion();
      else if (this.enfoque() && !document.fullscreenElement) void this.alternarEnfoque();
    } else if (evento.key === 'Backspace' || evento.key === 'Delete') {
      if (this.dibujando() && this.trazo().length) { evento.preventDefault(); this.deshacerVertice(); }
      else if (this.midiendo() && this.medida().length) { evento.preventDefault(); this.deshacerMedida(); }
    } else if (evento.key === 'Enter' && this.dibujando() === 'poligono') {
      this.cerrarPoligono();
    }
  }

  // ---------- Simulación de carga ----------

  cambiarCarga(nivel: NivelCarga): void {
    this.carga.set(nivel);
    if (nivel === 'normal') {
      this.flotaVirtual = [];
      this.posicionesVirtuales = [];
      this.fuente('flota-virtual')?.setData(vacio);
      cancelAnimationFrame(this.cuadroFps);
      this.fps.set(0);
      if (this.capas().calor) this.actualizarCalor();
      return;
    }
    this.rutasVirtuales = this.rutasParaCarga();
    this.flotaVirtual = generarFlotaVirtual(nivelesCarga[nivel].buques, this.rutasVirtuales);
    this.dibujarFlotaVirtual();
    this.medirFps();
    if (!this.reproduciendo()) this.alternarSimulacion();
  }

  /** Corredores de la flota real y rutas de referencia, sin repetir. */
  private rutasParaCarga(): RutaPrecalculada[] {
    const unicas = new Map<string, readonly Coordenada[]>();
    for (const ruta of [...this.buques.map(buque => buque.viaje.ruta), ...Object.values(rutasReferencia).map(ruta => ruta.puntos)]) {
      unicas.set(`${ruta[0]}|${ruta[ruta.length - 1]}|${ruta.length}`, ruta);
    }
    return [...unicas.values()].map(precalcularRuta);
  }

  private dibujarFlotaVirtual(): void {
    if (!this.flotaVirtual.length) return;
    const datos = flotaVirtualGeoJson(this.flotaVirtual, this.rutasVirtuales);
    this.posicionesVirtuales = datos.features.map(rasgo => rasgo.geometry.coordinates as Coordenada);
    this.fuente('flota-virtual')?.setData(datos);
  }

  /** Cuadros por segundo del navegador mientras dura la prueba de carga: evidencia de que no se satura. */
  private medirFps(): void {
    cancelAnimationFrame(this.cuadroFps);
    let cuadros = 0;
    let desde = performance.now();
    const contar = (ahora: number) => {
      cuadros++;
      if (ahora - desde >= 1000) {
        this.fps.set(Math.round((cuadros * 1000) / (ahora - desde)));
        cuadros = 0;
        desde = ahora;
      }
      if (this.carga() !== 'normal') this.cuadroFps = requestAnimationFrame(contar);
    };
    this.cuadroFps = requestAnimationFrame(contar);
  }

  // ---------- Selección ----------

  seleccionarBuque(id: string): void {
    this.cancelarBorrador();
    this.seleccion.set({ tipo: 'buque', id });
    this.seguir.set(true);
    if (this.estrecho) this.panelAbierto.set(false);
    const buque = this.buques.find(item => item.viaje.id === id);
    if (buque && this.mapa) this.mapa.flyTo({ center: buque.coord, zoom: Math.max(this.mapa.getZoom(), 4.2), speed: 1.4, essential: true });
    this.dibujarFlota();
    this.dibujarPuntos();
  }

  seleccionarPunto(id: string): void {
    const punto = this.puntos().find(item => item.id === id);
    if (!punto) return;
    this.seleccion.set({ tipo: 'punto', id });
    this.errorFormulario.set('');
    if (this.estrecho) this.panelAbierto.set(false);
    this.borrador.set(this.tiposPermitidos().includes(punto.tipo)
      ? {
        id: punto.id, nombre: punto.nombre, codigo: punto.codigo ?? '', tipo: punto.tipo, lat: punto.lat, lng: punto.lng, radioKm: punto.radioKm,
        notas: punto.notas ?? '', imagen: punto.imagen ?? null, zona: punto.zona ?? null,
      }
      : null);
    this.mapa?.flyTo({ center: [punto.lng, punto.lat], zoom: Math.max(this.mapa.getZoom(), 5), speed: 1.4, essential: true });
    this.dibujarFlota();
    this.dibujarPuntos();
  }

  cerrarDetalle(): void {
    this.cancelarBorrador();
    this.seleccion.set(null);
    this.dibujarFlota();
    this.dibujarPuntos();
  }

  // ---------- Puntos y geocercas ----------

  private nuevoPunto(coord: Coordenada): void {
    const tipo = this.tiposPermitidos()[0];
    this.seleccion.set(null);
    this.errorFormulario.set('');
    this.borrador.set({
      id: null, nombre: '', codigo: '', tipo, lat: Number(coord[1].toFixed(5)), lng: Number(envolver(coord[0]).toFixed(5)),
      radioKm: tipo === 'alerta' ? 80 : 25, notas: '', imagen: null, zona: null,
    });
    this.dibujarBorrador();
  }

  /** Marcador provisional del punto nuevo: también se arrastra y actualiza el formulario. */
  private dibujarBorrador(): void {
    const borrador = this.borrador();
    if (!this.mapa || !borrador || borrador.id) {
      this.marcadorBorrador?.remove();
      this.marcadorBorrador = undefined;
      this.dibujarGeocercas();
      return;
    }
    if (!this.marcadorBorrador) {
      const elemento = document.createElement('div');
      elemento.className = 'geo-pin geo-pin-borrador';
      elemento.innerHTML = '<span class="geo-pin-cabeza"><b>+</b></span><span class="geo-pin-nombre">Nuevo</span>';
      const nuevo = new Marker({ element: elemento, anchor: 'bottom', draggable: true }).setLngLat([borrador.lng, borrador.lat]).addTo(this.mapa);
      this.marcadorBorrador = nuevo;
      nuevo.on('drag', () => {
        const { lng, lat } = nuevo.getLngLat();
        this.borrador.update(actual => actual && { ...actual, lat: Number(lat.toFixed(5)), lng: Number(envolver(lng).toFixed(5)) });
        this.dibujarGeocercas();
      });
    }
    if (Number.isFinite(borrador.lat) && Number.isFinite(borrador.lng)) this.marcadorBorrador?.setLngLat([borrador.lng, borrador.lat]);
    this.dibujarGeocercas();
  }

  cambiarBorrador<K extends keyof BorradorPunto>(campo: K, valor: BorradorPunto[K]): void {
    this.borrador.update(actual => actual && { ...actual, [campo]: valor });
    const borrador = this.borrador();
    if (!borrador) return;
    if (borrador.id && (campo === 'lat' || campo === 'lng')) this.marcadoresPunto.get(borrador.id)?.setLngLat([borrador.lng, borrador.lat]);
    this.dibujarBorrador();
  }

  /** Imagen elegida en el formulario o, si no hay, la del tipo de punto. */
  imagenBorrador(): ImagenLugar {
    const borrador = this.borrador();
    return borrador ? imagenDe(borrador) : 'puerto';
  }

  quitarZona(): void {
    this.cambiarBorrador('zona', null);
  }

  numero(valor: string): number {
    return valor.trim() === '' ? Number.NaN : Number(valor);
  }

  private validar(borrador: BorradorPunto): string {
    if (borrador.nombre.trim().length < 2) return 'Escribe un nombre de al menos 2 caracteres.';
    if (borrador.codigo.trim() && !/^[A-Z]{2}[A-Z0-9]{3}$/u.test(borrador.codigo.trim().toUpperCase())) return 'El código UN/LOCODE tiene 5 caracteres: país (2 letras) y lugar (3), p. ej. ECGYE.';
    if (!Number.isFinite(borrador.lat) || borrador.lat < -90 || borrador.lat > 90) return 'La latitud debe estar entre -90 y 90.';
    if (!Number.isFinite(borrador.lng) || borrador.lng < -180 || borrador.lng > 180) return 'La longitud debe estar entre -180 y 180.';
    if (!Number.isFinite(borrador.radioKm) || borrador.radioKm < 0 || borrador.radioKm > 500) return 'El radio de la geocerca va de 0 a 500 km.';
    return '';
  }

  async guardarBorrador(): Promise<void> {
    const borrador = this.borrador();
    if (!borrador || this.guardando()) return;
    const problema = this.validar(borrador);
    this.errorFormulario.set(problema);
    if (problema) return;
    this.guardando.set(true);
    try {
      const { id, ...datos } = borrador;
      const existente = id ? this.puntos().find(punto => punto.id === id) : undefined;
      const punto = existente ? await this.geo.actualizarPunto(existente, datos) : await this.geo.crearPunto(datos);
      this.puntos.update(lista => existente ? lista.map(item => item.id === existente.id ? punto : item) : [...lista, punto]);
      this.avisar(existente ? 'Punto actualizado' : 'Punto creado', punto.local ? `${punto.nombre} se guardó en este navegador (sin conexión).` : `${punto.nombre} quedó sincronizado para Gerencia y Administración.`, 'info');
      this.marcadorBorrador?.remove();
      this.marcadorBorrador = undefined;
      this.borrador.set(null);
      this.seleccionarPunto(punto.id);
      void this.refrescarEventos();
    } catch (error) {
      this.errorFormulario.set(error instanceof ApiError ? error.message : 'No se pudo guardar el punto.');
    } finally {
      this.guardando.set(false);
    }
  }

  cancelarBorrador(): void {
    const borrador = this.borrador();
    if (borrador?.id) {
      const original = this.puntos().find(punto => punto.id === borrador.id);
      if (original) this.marcadoresPunto.get(original.id)?.setLngLat([original.lng, original.lat]);
    }
    this.borrador.set(null);
    this.errorFormulario.set('');
    this.dibujarBorrador();
  }

  async eliminarSeleccion(): Promise<void> {
    const punto = this.puntoSeleccionado();
    if (!punto) return;
    const aceptado = await this.confirmacion().ask({
      title: `¿Eliminar «${punto.nombre}»?`, message: 'El punto y su geocerca dejarán de verse en los mapas de Gerencia y Administración.',
      effects: ['Los eventos ya registrados se conservan en la auditoría geográfica.'], accept: 'Eliminar', tone: 'danger',
    });
    if (!aceptado) return;
    try {
      await this.geo.eliminarPunto(punto);
      this.puntos.update(lista => lista.filter(item => item.id !== punto.id));
      this.borrador.set(null);
      this.seleccion.set(null);
      this.dibujarPuntos();
      this.avisar('Punto eliminado', punto.nombre, 'info');
      void this.refrescarEventos();
    } catch (error) {
      this.errorFormulario.set(error instanceof ApiError ? error.message : 'No se pudo eliminar el punto.');
    }
  }

  private async moverPunto(id: string, { lng, lat }: { lng: number; lat: number }): Promise<void> {
    const punto = this.puntos().find(item => item.id === id);
    if (!punto) return;
    const coords = { lat: Number(lat.toFixed(5)), lng: Number(envolver(lng).toFixed(5)) };
    try {
      const actualizado = await this.geo.actualizarPunto(punto, coords);
      this.puntos.update(lista => lista.map(item => item.id === id ? actualizado : item));
      this.borrador.update(actual => actual?.id === id ? { ...actual, ...coords } : actual);
      this.dibujarPuntos();
      this.avisar('Posición actualizada', `${punto.nombre}: ${coordTexto([coords.lng, coords.lat])}`, 'info');
      void this.refrescarEventos();
    } catch (error) {
      this.marcadoresPunto.get(id)?.setLngLat([punto.lng, punto.lat]);
      this.avisar('No se pudo mover el punto', error instanceof ApiError ? error.message : 'Inténtalo de nuevo.', 'alerta');
    }
  }

  private async refrescarEventos(): Promise<void> {
    const eventos = await this.geo.eventos(this.vida.signal, this.filtroEventos());
    if (eventos.length || this.enLinea()) this.eventos.set(eventos);
    if (this.capas().calor) void this.cargarCalor(true);
    void this.contarDesviosRecientes();
  }

  private async contarDesviosRecientes(): Promise<void> {
    const desvios = await this.geo.eventos(this.vida.signal, 'alertas');
    const limite = Date.now() - 86_400_000;
    this.desviosRecientes.set(desvios.filter(evento => Date.parse(evento.fecha) >= limite).length);
  }

  filtrarEventos(filtro: FiltroEvento): void {
    this.filtroEventos.set(filtro);
    void this.refrescarEventos();
  }

  /** Atajo de los indicadores de Gerencia: filtra la flota o abre los desvíos. */
  verEstado(estado: EstadoMapa | 'todos'): void {
    this.pestana.set('flota');
    this.filtro.set(this.filtro() === estado ? 'todos' : estado);
  }

  verDesvios(): void {
    this.pestana.set('eventos');
    this.filtrarEventos('alertas');
  }

  /** Atajo de los indicadores de Administración: filtra los puntos por tipo. */
  verTipo(tipo: TipoPunto): void {
    this.pestana.set('puntos');
    this.filtroTipo.set(this.filtroTipo() === tipo ? 'todos' : tipo);
  }

  /** Centra el mapa en el evento y lo señala unos segundos con un pulso y su descripción. */
  irAEvento(evento: EventoGeo): void {
    const mapa = this.mapa;
    if (!mapa || evento.lat === null || evento.lng === null) return;
    const coord: Coordenada = [evento.lng, evento.lat];
    if (this.estrecho) this.panelAbierto.set(false);
    mapa.flyTo({ center: coord, zoom: Math.max(mapa.getZoom(), 5.5), speed: 1.4, essential: true });
    this.marcadorEvento?.remove();
    this.popupEvento?.remove();
    clearTimeout(this.temporizadorEvento);
    const pulso = document.createElement('div');
    pulso.className = `geo-pulso geo-pulso-${evento.tipo}`;
    this.marcadorEvento = new Marker({ element: pulso }).setLngLat(coord).addTo(mapa);
    this.popupEvento = new Popup({ closeButton: false, offset: 14, className: 'geo-popup' }).setLngLat(coord)
      .setHTML(`<strong>${this.escapar(etiquetasEvento[evento.tipo] ?? evento.tipo)}</strong><span>${this.escapar(evento.detalle)}</span>`
        + `<span>${this.escapar(this.fecha(evento.fecha))}</span>`)
      .addTo(mapa);
    this.temporizadorEvento = setTimeout(() => {
      this.marcadorEvento?.remove();
      this.marcadorEvento = undefined;
    }, 6000);
  }

  // ---------- Simulador ----------

  alternarSimulacion(): void {
    if (this.reproduciendo()) {
      this.reproduciendo.set(false);
      clearInterval(this.reloj);
      return;
    }
    this.reproduciendo.set(true);
    this.reloj = setInterval(() => this.paso(), pasoMs);
  }

  reiniciarSimulacion(): void {
    this.reproduciendo.set(false);
    clearInterval(this.reloj);
    this.horasSimuladas.set(0);
    this.buques = this.buques.map(buque => this.nuevoBuque(buque.viaje));
    if (this.flotaVirtual.length) {
      this.flotaVirtual = generarFlotaVirtual(this.flotaVirtual.length, this.rutasVirtuales);
      this.dibujarFlotaVirtual();
    }
    this.version.update(v => v + 1);
    this.dibujarFlota();
  }

  private paso(): void {
    const horas = (pasoMs / 1000) * this.velocidad();
    this.horasSimuladas.update(valor => valor + horas);
    const ahora = Date.now();
    for (const buque of this.buques) {
      if (!this.enMovimiento(buque)) continue;
      const antes = buque.estado;
      buque.recorridoKm = Math.min(buque.totalKm, buque.recorridoKm + nudosAKmh(buque.viaje.velocidadNudos) * horas);
      this.ubicar(buque);
      if (buque.estado === 'puerto' && antes !== 'puerto') {
        this.avisar(`${buque.viaje.buque} llegó a destino`, `${buque.viaje.destino} · ${fechaHora.format(this.inicio + this.horasSimuladas() * 3_600_000)}`, 'info');
      }
      this.revisarGeocercas(buque);
      if (ahora - buque.ultimoReporte >= reporteMs) {
        buque.ultimoReporte = ahora;
        void this.geo.reportarPosicion(buque.viaje.id, {
          lat: buque.coord[1], lng: buque.coord[0], rumbo: buque.rumbo, velocidadNudos: buque.viaje.velocidadNudos,
          avance: Math.min(1, buque.recorridoKm / (buque.totalKm || 1)),
        });
      }
    }
    if (this.flotaVirtual.length) {
      avanzarFlota(this.flotaVirtual, this.rutasVirtuales, horas);
      this.dibujarFlotaVirtual();
    } else if (!this.buques.some(buque => this.enMovimiento(buque))) {
      this.alternarSimulacion();
    }
    this.version.update(v => v + 1);
    this.dibujarFlota();
    if (this.capas().calor && ahora - this.ultimoCalor > 2000) this.actualizarCalor();
    const seleccion = this.seleccion();
    if (this.seguir() && seleccion?.tipo === 'buque' && this.mapa && !this.mapa.isMoving()) {
      const buque = this.buques.find(item => item.viaje.id === seleccion.id);
      if (buque) this.mapa.easeTo({ center: buque.coord, duration: pasoMs, easing: t => t });
    }
  }

  /** Compara las geocercas de antes y después del paso: cada cruce genera aviso y evento en la API. */
  /** Una zona poligonal sustituye al círculo del radio. */
  private dentroDe(punto: GeoPunto, coord: Coordenada): boolean {
    return punto.zona ? dentroDeZona(punto.zona, coord) : dentroDeGeocerca(coord, [punto.lng, punto.lat], punto.radioKm);
  }

  private revisarGeocercas(buque: Buque): void {
    const dentro = new Set(this.puntos().filter(punto => this.dentroDe(punto, buque.coord)).map(p => p.id));
    for (const punto of this.puntos()) {
      const entra = dentro.has(punto.id) && !buque.geocercas.has(punto.id);
      const sale = !dentro.has(punto.id) && buque.geocercas.has(punto.id);
      if (!entra && !sale) continue;
      const detalle = `${buque.viaje.buque} ${entra ? 'entró en' : 'salió de'} ${etiquetasTipo[punto.tipo].toLowerCase()} «${punto.nombre}»`;
      this.avisar(entra ? 'Entrada a geocerca' : 'Salida de geocerca', detalle, punto.tipo === 'alerta' && entra ? 'alerta' : 'info');
      void this.geo.registrarEvento({
        tipo: entra ? 'geocerca_entrada' : 'geocerca_salida', detalle, puntoId: punto.id, viajeId: buque.viaje.id,
        lat: buque.coord[1], lng: buque.coord[0],
      }).then(() => this.refrescarEventos());
    }
    buque.geocercas = dentro;
  }

  /** Aparta el buque ~85 km de su ruta (o lo devuelve): permite mostrar la detección de desvíos. */
  alternarDesvio(id: string): void {
    const buque = this.buques.find(item => item.viaje.id === id);
    if (!buque || buque.recorridoKm >= buque.totalKm - 0.5) return;
    buque.desvioLateral = buque.desvioLateral ? 0 : 85;
    this.ubicar(buque);
    if (buque.estado === 'desviado') {
      const detalle = `${buque.viaje.buque} se apartó ${entero.format(desvioKm(buque.viaje.ruta, buque.coord))} km de la ruta ${buque.viaje.origen} → ${buque.viaje.destino}`;
      this.avisar('Desvío de ruta', detalle, 'alerta');
      void this.geo.registrarEvento({ tipo: 'desvio', detalle, viajeId: buque.viaje.id, lat: buque.coord[1], lng: buque.coord[0] }).then(() => this.refrescarEventos());
    } else {
      this.avisar('Rumbo corregido', `${buque.viaje.buque} volvió a su ruta.`, 'info');
    }
    this.version.update(v => v + 1);
    this.dibujarFlota();
  }

  // ---------- Avisos ----------

  private avisar(titulo: string, detalle: string, nivel: Aviso['nivel']): void {
    const id = ++this.siguienteAviso;
    this.avisos.update(lista => [...lista.slice(-2), { id, titulo, detalle, nivel }]);
    setTimeout(() => this.cerrarAviso(id), nivel === 'alerta' ? 8000 : 5000);
  }

  cerrarAviso(id: number): void {
    this.avisos.update(lista => lista.filter(aviso => aviso.id !== id));
  }

  fecha(valor: string): string {
    const tiempo = Date.parse(valor);
    return Number.isFinite(tiempo) ? fechaHora.format(tiempo) : '—';
  }

  formatoCoord(punto: GeoPunto): string {
    return coordTexto([punto.lng, punto.lat]);
  }
}
