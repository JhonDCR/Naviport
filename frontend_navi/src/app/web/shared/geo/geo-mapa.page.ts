import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, isDevMode, signal, viewChild, ViewEncapsulation,
} from '@angular/core';
import { WebAyudaComponent } from '../ui/web-ayuda.component';
import { ActivatedRoute } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  analyticsOutline, arrowUndoOutline, boatOutline, checkmarkOutline, chevronBackOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline,
  closeOutline, compassOutline, contractOutline, createOutline, cubeOutline, expandOutline, eyeOffOutline, eyeOutline, flameOutline, layersOutline,
  locateOutline, pause, play, refreshOutline, scanOutline, searchOutline, shapesOutline, speedometerOutline, trashOutline,
} from 'ionicons/icons';
import type { Feature, FeatureCollection, Geometry, LineString } from 'geojson';
import {
  LngLatBounds, Map as MapaGl, Marker, NavigationControl, Popup, ScaleControl, setWorkerUrl, type GeoJSONSource, type MapMouseEvent, type Offset,
} from 'maplibre-gl';
import { WebTheme } from '../ui/web-theme';
import { WebSessionService } from '../../acceso/web-session.service';
import { ApiError } from '../api/session-api';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import {
  alinear, dentroDeGeocerca, desplazar, desvioKm, distanciaKm, envolver, etaHoras, kmAMillas, largoKm, nudosAKmh, poligonoGeocerca, posicionEn,
  tramoEntre, tramos,
} from './geo-math';
import {
  agregarCapas, anchoCorredorZoom0, aplicarBase, aplicarPaleta, capasDeGrupo, coloresEstado, coloresTipo, estiloBase, siluetaBuque, vacio, vistaCorredor,
  type Base,
} from './geo-estilo';
import { crearFichaBuque, crearFichaPuerto, type AccionFicha, type DatosFichaBuque, type DatosFichaPuerto, type FichaBuque } from './geo-fichas';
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
  ayudasCapa, capasMapa, estadosMapa, etiquetasCapa, etiquetasEstado, etiquetasEvento, etiquetasFuente, etiquetasTipo, filtrosEvento, fuentesNoReales,
  rutasReferencia, tiposGerencia, tiposPunto, type BorradorPunto, type CapaMapa, type Contenedor, type Coordenada, type EstadoMapa, type EventoGeo,
  type FiltroEvento, type FuentePosicion, type GeoPunto, type PuertoCatalogo, type TipoPunto, type ViajeMapa,
} from './geo.models';
import { GeoService, geocercaCercana, type PuntoHistorial } from './geo.service';

type Modo = 'gerente' | 'admin';
type Velocidad = 1 | 5 | 20;

/** Estado mutable de un buque en la simulación; `version` avisa a la vista de cada cambio. */
interface Buque {
  viaje: ViajeMapa;
  totalKm: number;
  /** Kilómetros recorridos según la última posición real (o el horario): lo que sigue es simulación. */
  inicialKm: number;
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
/** Distancia a un puerto para considerar que una ruta empieza o termina en él. */
const radioPuertoKm = 60;
/** Cada cuánto se vuelve a pedir el historial del buque seleccionado mientras corre la simulación. */
const refrescoHistorialMs = 30_000;

/** Ficha flotante abierta sobre el mapa (una a la vez). */
interface FichaMapa { popup: Popup; tipo: 'buque' | 'punto' | 'catalogo'; id: string; buque?: FichaBuque }

/** Desplazamiento de la ficha de un pin (anclado por abajo y de ~46 px de alto) según hacia dónde se abra. */
const desplazamientoPin: Offset = {
  center: [0, -22], top: [0, 6], bottom: [0, -46], left: [16, -22], right: [-16, -22],
  'top-left': [0, 6], 'top-right': [0, 6], 'bottom-left': [0, -46], 'bottom-right': [0, -46],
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

// Hora de Guayaquil, como el resto de la web (sin zona usaba la del navegador).
const fechaHora = new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Guayaquil' });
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
  private readonly tema = inject(WebTheme);
  readonly icons = {
    analyticsOutline, arrowUndoOutline, boatOutline, checkmarkOutline, chevronBackOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline,
    closeOutline, compassOutline, contractOutline, createOutline, cubeOutline, expandOutline, eyeOffOutline, eyeOutline, flameOutline, layersOutline,
    locateOutline, pause, play, refreshOutline, scanOutline, searchOutline, shapesOutline, speedometerOutline, trashOutline,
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
  readonly ayudasCapa = ayudasCapa;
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
    { clave: 'neutro', nombre: 'Neutro' }, { clave: 'estandar', nombre: 'Calles' }, { clave: 'satelital', nombre: 'Satélite' },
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
  readonly capas = signal<Record<CapaMapa, boolean>>({ rutas: true, estelas: true, corredores: false, historial: true, geocercas: true, puntos: true, calor: false });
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
  readonly base = signal<Base>('neutro');
  readonly nautica = signal(false);
  readonly tresD = signal(false);
  readonly midiendo = signal(false);
  readonly medida = signal<readonly Coordenada[]>([]);
  readonly editando = signal(false);
  readonly seguir = signal(true);
  readonly seleccion = signal<{ tipo: 'buque' | 'punto'; id: string } | null>(null);
  /** La ficha lateral del buque: se abre desde la lista o con «Ver detalle»; un clic en el mapa abre solo la ficha flotante. */
  readonly detalleAbierto = signal(false);
  /** Posiciones guardadas del buque seleccionado: `undefined` mientras carga, `null` si no hay historial disponible. */
  readonly historial = signal<readonly PuntoHistorial[] | null | undefined>(null);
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
  private ficha?: FichaMapa;
  private ultimoHistorial = 0;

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

  /** Hay búsqueda o algún filtro aplicado: se ofrece limpiarlos de una vez. */
  readonly hayFiltros = computed(() => !!this.busqueda().trim() || this.filtro() !== 'todos' || this.filtroTipo() !== 'todos');
  /** La simulación movió la flota (o genera buques virtuales): las posiciones en pantalla ya no son las reportadas. */
  readonly simulacionActiva = computed(() => this.reproduciendo() || this.horasSimuladas() > 0 || this.carga() !== 'normal');

  readonly textoHistorial = computed(() => {
    const puntos = this.historial();
    if (!this.capas().historial) return 'Capa apagada en «Capas».';
    if (puntos === undefined) return 'Consultando…';
    if (puntos === null) return this.buqueSeleccionado()?.demo ? 'La flota de demostración no guarda posiciones.' : 'No pudimos consultar el historial.';
    if (!puntos.length) return 'Aún no hay posiciones guardadas. Con la simulación en marcha se guarda una por minuto.';
    return `${puntos.length} ${puntos.length === 1 ? 'posición' : 'posiciones'} desde ${this.fecha(puntos[0].registradaEn)}`;
  });

  readonly buqueSeleccionado = computed(() => {
    this.version();
    const actual = this.seleccion();
    const buque = actual?.tipo === 'buque' && this.detalleAbierto() ? this.buques.find(item => item.viaje.id === actual.id) : undefined;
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
    // El mapa base «Neutro» y los trazos siguen al tema del panel (gris claro u oscuro, sin tinte azul).
    effect(() => {
      const oscuro = this.tema.dark();
      if (!this.mapa || !this.listo) return;
      aplicarBase(this.mapa, this.base(), oscuro);
      aplicarPaleta(this.mapa, oscuro);
    });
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
      if (!signal.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos cargar la flota ni los puntos. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.cargando.set(false);
    }
  }

  private nuevoBuque(viaje: ViajeMapa): Buque {
    const totalKm = largoKm(viaje.ruta);
    const buque: Buque = {
      viaje, totalKm, inicialKm: totalKm * viaje.avanceInicial, recorridoKm: totalKm * viaje.avanceInicial, coord: viaje.ruta[0], rumbo: 0, desvioLateral: 0,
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

  /** Lo que avanzó la simulación (o el desvío simulado) manda sobre la fuente de la última posición real. */
  private fuenteDe(buque: Buque): FuentePosicion {
    return buque.recorridoKm - buque.inicialKm > 0.5 || buque.desvioLateral ? 'simulador' : buque.viaje.posicion.fuente;
  }

  private actualizadaDe(buque: Buque): string {
    if (this.fuenteDe(buque) === 'simulador') return `${this.relojSimulado()} (hora simulada)`;
    const { actualizada, fuente } = buque.viaje.posicion;
    if (actualizada) return this.fecha(actualizada);
    if (fuente === 'horario') return 'Sin reportes: según la salida y la llegada previstas';
    return fuente === 'demo' ? 'Datos de demostración' : 'Sin reportes todavía';
  }

  private resumen(buque: Buque) {
    const avance = buque.totalKm ? buque.recorridoKm / buque.totalKm : 1;
    const fuente = this.fuenteDe(buque);
    return {
      id: buque.viaje.id, nombre: buque.viaje.buque, codigo: buque.viaje.codigo, origen: buque.viaje.origen, destino: buque.viaje.destino,
      estado: buque.estado, avance: Math.round(avance * 100), velocidad: this.enMovimiento(buque) ? buque.viaje.velocidadNudos : 0,
      demo: buque.viaje.demo, fuente, fuenteTexto: etiquetasFuente[fuente], fuenteNoReal: fuentesNoReales.has(fuente),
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
      actualizada: this.actualizadaDe(buque),
      rutaEstimada: buque.viaje.rutaEstimada,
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
      agregarCapas(mapa, this.capas());
      this.conectarCapas(mapa);
      aplicarBase(mapa, this.base(), this.tema.dark());
      aplicarPaleta(mapa, this.tema.dark());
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
    // Una tesela que no carga (sin red) es normal y no se informa; un error de estilo, en desarrollo, sí debe verse.
    mapa.on('error', evento => {
      if (isDevMode() && !('tile' in evento) && !('sourceId' in evento)) console.warn('[geovisor]', evento.error?.message ?? evento);
    });
    // El panel lateral cambia el ancho del lienzo: MapLibre debe recalcular su tamaño.
    const observador = new ResizeObserver(() => mapa.resize());
    observador.observe(this.contenedorMapa().nativeElement);
    this.vida.signal.addEventListener('abort', () => observador.disconnect());
  }

  /** Clics y cursor sobre las capas interactivas (las capas en sí se definen en `geo-estilo.ts`). */
  private conectarCapas(mapa: MapaGl): void {
    mapa.on('click', 'flota-virtual', event => {
      const rasgo = event.features?.[0];
      if (!rasgo || this.herramientaAbierta() || this.editando()) return;
      const props = rasgo.properties as { id: number; nudos: number };
      const elemento = document.createElement('div');
      elemento.className = 'geo-ficha geo-ficha-mini';
      const titulo = document.createElement('strong');
      titulo.textContent = `Buque virtual #${props.id + 1}`;
      const detalle = document.createElement('span');
      detalle.textContent = `${props.nudos} kn · generado para la prueba de carga`;
      elemento.append(titulo, detalle);
      new Popup({ closeButton: false, offset: 8, className: 'geo-popup' }).setLngLat(event.lngLat).setDOMContent(elemento).addTo(mapa);
    });
    for (const capa of ['catalogo', 'historial-puntos']) {
      mapa.on('mouseenter', capa, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', capa, () => { mapa.getCanvas().style.cursor = this.cursor(); });
    }
    mapa.on('click', 'catalogo', event => {
      const rasgo = event.features?.[0];
      if (!rasgo || this.editando() || this.herramientaAbierta() || rasgo.geometry.type !== 'Point') return;
      const props = rasgo.properties as { id: string; nombre: string; pais: string };
      this.abrirFichaCatalogo(props, rasgo.geometry.coordinates as Coordenada);
    });
    mapa.on('click', 'historial-puntos', event => {
      const rasgo = event.features?.[0];
      if (!rasgo || this.herramientaAbierta() || rasgo.geometry.type !== 'Point') return;
      const props = rasgo.properties as { fuente: string; registradaEn: string };
      const elemento = document.createElement('div');
      elemento.className = 'geo-ficha geo-ficha-mini';
      const titulo = document.createElement('strong');
      titulo.textContent = props.fuente === 'telemetria' ? 'Posición de telemetría' : 'Posición simulada';
      const detalle = document.createElement('span');
      detalle.textContent = `${this.fecha(props.registradaEn)} · ${coordTexto(rasgo.geometry.coordinates as Coordenada)}`;
      elemento.append(titulo, detalle);
      new Popup({ closeButton: false, offset: 8, className: 'geo-popup' }).setLngLat(event.lngLat).setDOMContent(elemento).addTo(mapa);
    });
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
    this.dibujarCorredores();
    this.dibujarFiguras();
    this.aplicarCapas();
    if (this.capas().calor) this.actualizarCalor();
    if (encuadrar) this.mapa.fitBounds(vistaCorredor, { padding: { top: 70, bottom: 90, left: 40, right: 60 }, duration: 0 });
  }

  private dibujarCatalogo(): void {
    this.fuente('catalogo')?.setData({
      type: 'FeatureCollection',
      features: this.catalogo().map(puerto => ({ type: 'Feature', properties: { id: puerto.id, nombre: puerto.nombre, pais: puerto.pais }, geometry: { type: 'Point', coordinates: [puerto.lng, puerto.lat] } })),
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
    elemento.addEventListener('click', evento => {
      evento.stopPropagation();
      if (this.editando()) this.seleccionarPunto(punto.id);
      else this.abrirFichaPunto(punto.id);
    });
    const marcador = new Marker({ element: elemento, anchor: 'bottom' }).setLngLat([punto.lng, punto.lat]).addTo(mapa);
    marcador.on('dragend', () => void this.moverPunto(punto.id, marcador.getLngLat()));
    this.marcadoresPunto.set(punto.id, marcador);
    return marcador;
  }

  /** Kilómetros en los que termina lo real y empieza lo simulado (sin pasar de la posición actual). */
  private tramosDe(buque: Buque): { recorrido: Coordenada[]; simulado: Coordenada[]; pendiente: Coordenada[] } {
    const real = Math.min(buque.inicialKm, buque.recorridoKm);
    const recorrido = tramos(buque.viaje.ruta, real).recorrido;
    const simulado = tramoEntre(buque.viaje.ruta, real, buque.recorridoKm);
    // La estela termina en la posición real (incluido el desvío) para que no quede despegada del buque.
    const final = buque.desvioLateral ? [buque.coord] : [];
    if (simulado.length > 1) simulado.push(...final);
    else if (recorrido.length > 1) recorrido.push(...final);
    return { recorrido, simulado, pendiente: tramos(buque.viaje.ruta, buque.recorridoKm).proyectado };
  }

  private dibujarFlota(): void {
    const mapa = this.mapa;
    if (!mapa || !this.listo) return;
    const seleccion = this.seleccion();
    const seleccionado = seleccion?.tipo === 'buque' ? seleccion.id : null;
    const linea = (coordinates: Coordenada[], properties: Record<string, unknown>): Feature<LineString> =>
      ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });
    const rutas: Feature[] = [];
    const estelas: Feature[] = [];
    const activa: Feature[] = [];
    for (const buque of this.buques) {
      const { recorrido, simulado, pendiente } = this.tramosDe(buque);
      const color = coloresEstado[buque.estado];
      if (pendiente.length > 1) rutas.push(linea(pendiente, { estimada: buque.viaje.rutaEstimada }));
      if (recorrido.length > 1) estelas.push(linea(recorrido, { tramo: 'recorrido', color }));
      if (simulado.length > 1) estelas.push(linea(simulado, { tramo: 'simulado', color }));
      if (buque.viaje.id === seleccionado) {
        if (recorrido.length > 1) activa.push(linea(recorrido, { tramo: 'recorrido' }));
        if (simulado.length > 1) activa.push(linea(simulado, { tramo: 'simulado' }));
        if (pendiente.length > 1) activa.push(linea(pendiente, { tramo: 'pendiente' }));
      }
      this.marcarBuque(mapa, buque, buque.viaje.id === seleccionado);
    }
    this.fuente('rutas')?.setData({ type: 'FeatureCollection', features: rutas });
    this.fuente('estelas')?.setData({ type: 'FeatureCollection', features: estelas });
    this.fuente('ruta-activa')?.setData({ type: 'FeatureCollection', features: activa });
    // Con un buque seleccionado, el resto de rutas pasa a segundo plano.
    const hayActivo = activa.length > 0;
    mapa.setPaintProperty('rutas-pendientes', 'line-opacity', hayActivo ? 0.35 : 0.9);
    mapa.setPaintProperty('rutas-estimadas', 'line-opacity', hayActivo ? 0.35 : 0.85);
    mapa.setPaintProperty('rutas-flechas', 'icon-opacity', hayActivo ? 0.3 : 0.85);
    mapa.setPaintProperty('estelas', 'line-opacity', hayActivo ? 0.45 : 0.95);
    mapa.setPaintProperty('estelas-simuladas', 'line-opacity', hayActivo ? 0.4 : 0.9);
    this.actualizarFichaBuque();
  }

  /** Corredor de tolerancia de cada ruta: cambia solo al cargar la flota (las rutas no se mueven). */
  private dibujarCorredores(): void {
    this.fuente('corredores')?.setData({
      type: 'FeatureCollection',
      features: this.buques.filter(buque => buque.viaje.ruta.length > 1).map(buque => ({
        type: 'Feature', properties: { ancho: anchoCorredorZoom0(buque.viaje.ruta, umbralDesvioKm * 2) },
        geometry: { type: 'LineString', coordinates: buque.viaje.ruta },
      })),
    });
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
    elemento.addEventListener('click', evento => {
      evento.stopPropagation();
      if (!this.herramientaAbierta()) this.abrirFichaBuque(buque.viaje.id);
    });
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
    if (this.mapa && this.listo) aplicarBase(this.mapa, base, this.tema.dark());
  }

  // ---------- Capas y mapa de calor ----------

  alternarCapa(capa: CapaMapa): void {
    this.capas.update(actual => ({ ...actual, [capa]: !actual[capa] }));
    this.aplicarCapas();
    if (capa === 'calor' && this.capas().calor) void this.cargarCalor();
    const seleccion = this.seleccion();
    if (capa === 'historial' && this.capas().historial && seleccion?.tipo === 'buque') void this.cargarHistorial(seleccion.id);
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
    if (this.editando()) this.avisar('Edición activa', 'Haz clic en el mapa para colocar un punto o arrastra uno existente para moverlo.', 'info');
  }

  recentrar(): void {
    this.mapa?.fitBounds(vistaCorredor, { padding: this.margenLibre(), bearing: 0, pitch: this.mapa.getPitch(), duration: 900 });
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
    if (destino?.closest('input, textarea, select, dialog, [role="dialog"]')) return;
    if (evento.key === 'Escape') {
      if (this.dibujando() && this.trazo().length) this.cancelarTrazo();
      else if (this.dibujando()) this.salirDibujo();
      else if (this.midiendo()) this.alternarMedicion();
      else if (this.ficha) this.cerrarFicha();
      else if (this.seleccion() && !this.borrador()?.id && !this.guardando()) this.cerrarDetalle();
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

  /**
   * Selecciona un buque: resalta su ruta, pide su historial y, con `detalle`, abre la ficha lateral y lo sigue.
   * `volar` centra el mapa en él (desde la lista; en un clic sobre el mapa el buque ya está a la vista).
   */
  seleccionarBuque(id: string, { detalle = true, volar = true } = {}): void {
    this.cancelarBorrador();
    const anterior = this.seleccion();
    this.seleccion.set({ tipo: 'buque', id });
    this.detalleAbierto.set(detalle);
    this.seguir.set(detalle);
    if (detalle) this.cerrarFicha();
    if (detalle && this.estrecho) this.panelAbierto.set(false);
    const buque = this.buques.find(item => item.viaje.id === id);
    if (volar && buque && this.mapa) this.mapa.flyTo({ center: buque.coord, zoom: Math.max(this.mapa.getZoom(), 4.2), speed: 1.4, essential: true });
    if (anterior?.id !== id) void this.cargarHistorial(id);
    this.dibujarFlota();
    this.dibujarPuntos();
  }

  seleccionarPunto(id: string): void {
    const punto = this.puntos().find(item => item.id === id);
    if (!punto) return;
    this.cerrarFicha();
    this.seleccion.set({ tipo: 'punto', id });
    this.detalleAbierto.set(true);
    this.limpiarHistorial();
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
    this.cerrarFicha();
    this.seleccion.set(null);
    this.detalleAbierto.set(false);
    this.limpiarHistorial();
    this.dibujarFlota();
    this.dibujarPuntos();
  }

  /** Encuadra toda la ruta del buque, dejando sitio a la ficha lateral si está abierta. */
  centrarRuta(id: string): void {
    const ruta = this.buques.find(item => item.viaje.id === id)?.viaje.ruta;
    if (!ruta?.length || !this.mapa) return;
    const limites = ruta.reduce((caja, coord) => caja.extend(coord), new LngLatBounds(ruta[0], ruta[0]));
    this.seguir.set(false);
    this.mapa.fitBounds(limites, { padding: this.margenLibre(), maxZoom: 7, duration: 900 });
  }

  /** Margen del lienzo que tapan la barra de herramientas, el simulador y la ficha lateral: los encuadres lo respetan. */
  private margenLibre(): { top: number; bottom: number; left: number; right: number } {
    const lienzo = this.contenedorMapa().nativeElement.getBoundingClientRect();
    const caja = (selector: string) => this.host.nativeElement.querySelector(selector)?.getBoundingClientRect();
    const barra = caja('.geo-herramientas');
    const simulador = caja('.geo-simulador');
    const detalle = caja('.geo-detalle');
    return {
      top: Math.max(60, (barra ? barra.bottom - lienzo.top : 0) + 24),
      bottom: Math.max(50, (simulador ? lienzo.bottom - simulador.top : 0) + 24),
      left: 50,
      right: Math.max(60, (detalle ? lienzo.right - detalle.left : 0) + 30),
    };
  }

  // ---------- Fichas flotantes del mapa ----------

  private datosFichaBuque(buque: Buque): DatosFichaBuque {
    const resumen = this.resumen(buque);
    return {
      nombre: resumen.nombre, codigo: `${resumen.codigo}${buque.viaje.imo !== '—' ? ' · IMO ' + buque.viaje.imo.replace(/^IMO-?/u, '') : ''}`,
      estado: etiquetasEstado[buque.estado], colorEstado: coloresEstado[buque.estado], origen: resumen.origen, destino: resumen.destino,
      avance: resumen.avance, coordenadas: coordTexto(buque.coord), actualizada: this.actualizadaDe(buque), fuente: resumen.fuenteTexto,
      fuenteNoReal: resumen.fuenteNoReal, rutaEstimada: buque.viaje.rutaEstimada,
    };
  }

  /** Clic en un buque del mapa: ficha flotante con lo esencial y su ruta resaltada, sin abrir la ficha lateral. */
  abrirFichaBuque(id: string): void {
    const buque = this.buques.find(item => item.viaje.id === id);
    if (!buque || !this.mapa) return;
    if (this.detalleAbierto() && this.seleccion()?.id === id) return;
    this.seleccionarBuque(id, { detalle: false, volar: false });
    const ficha = crearFichaBuque(this.datosFichaBuque(buque), () => this.cerrarFicha(), [
      { texto: 'Centrar ruta', alPulsar: () => this.centrarRuta(id) },
      { texto: 'Ver detalle', principal: true, alPulsar: () => this.seleccionarBuque(id, { volar: false }) },
    ]);
    this.mostrarFicha({ tipo: 'buque', id, buque: ficha }, buque.coord, ficha.elemento, 22);
  }

  /** Buques de la flota cuyo origen o destino está junto a esta posición. */
  private buquesEnPuerto(coord: Coordenada): string[] {
    return this.buques.flatMap(buque => {
      const ruta = buque.viaje.ruta;
      if (distanciaKm(ruta[ruta.length - 1], coord) < radioPuertoKm) return [`${buque.viaje.buque} · llega`];
      if (distanciaKm(ruta[0], coord) < radioPuertoKm) return [`${buque.viaje.buque} · zarpa`];
      return [];
    });
  }

  private accionAcercar(coord: Coordenada): AccionFicha {
    return { texto: 'Acercar', alPulsar: () => this.mapa?.flyTo({ center: coord, zoom: Math.max(this.mapa.getZoom(), 7.5), speed: 1.4, essential: true }) };
  }

  abrirFichaPunto(id: string): void {
    const punto = this.puntos().find(item => item.id === id);
    if (!punto || !this.mapa) return;
    const coord: Coordenada = [punto.lng, punto.lat];
    const editable = this.tiposPermitidos().includes(punto.tipo);
    const datos: DatosFichaPuerto = {
      nombre: punto.nombre, tipo: etiquetasTipo[punto.tipo], colorTipo: coloresTipo[punto.tipo], codigo: punto.codigo,
      subtitulo: punto.notas ?? (punto.local ? 'Guardado solo en este navegador.' : ''),
      coordenadas: coordTexto(coord),
      filas: [
        { etiqueta: 'Geocerca', valor: punto.zona ? 'Zona poligonal' : punto.radioKm ? `${punto.radioKm} km de radio` : 'Sin geocerca' },
        { etiqueta: 'Actualizado', valor: punto.actualizado ? this.fecha(punto.actualizado) : 'Sin cambios registrados' },
      ],
      buques: this.buquesEnPuerto(coord),
    };
    const elemento = crearFichaPuerto(datos, () => this.cerrarFicha(), [
      this.accionAcercar(coord),
      { texto: editable ? 'Editar punto' : 'Ver detalle', principal: true, alPulsar: () => this.seleccionarPunto(id) },
    ]);
    this.mostrarFicha({ tipo: 'punto', id }, coord, elemento, desplazamientoPin);
  }

  private abrirFichaCatalogo(puerto: { id: string; nombre: string; pais: string }, coord: Coordenada): void {
    const elemento = crearFichaPuerto({
      nombre: puerto.nombre, tipo: 'Puerto', colorTipo: coloresTipo.puerto, codigo: null,
      subtitulo: `${puerto.pais ? puerto.pais + ' · ' : ''}Catálogo de puertos`, coordenadas: coordTexto(coord), filas: [], buques: this.buquesEnPuerto(coord),
    }, () => this.cerrarFicha(), [this.accionAcercar(coord)]);
    this.mostrarFicha({ tipo: 'catalogo', id: puerto.id }, coord, elemento, 10);
  }

  private mostrarFicha(datos: Omit<FichaMapa, 'popup'>, coord: Coordenada, elemento: HTMLElement, offset: Offset): void {
    if (!this.mapa) return;
    this.cerrarFicha();
    const popup = new Popup({ closeButton: false, offset, maxWidth: '300px', className: 'geo-popup geo-popup-ficha', focusAfterOpen: false })
      .setLngLat(coord).setDOMContent(elemento).addTo(this.mapa);
    const ficha: FichaMapa = { ...datos, popup };
    this.ficha = ficha;
    // Un clic en el mapa también cierra la ficha (MapLibre): se limpia igual que con la «X».
    popup.on('close', () => {
      if (this.ficha !== ficha) return;
      this.ficha = undefined;
      this.alCerrarFicha(ficha);
    });
  }

  cerrarFicha(): void {
    const ficha = this.ficha;
    if (!ficha) return;
    this.ficha = undefined;
    ficha.popup.remove();
    this.alCerrarFicha(ficha);
  }

  /** Si el buque solo estaba resaltado por la ficha flotante, cerrarla lo deselecciona. */
  private alCerrarFicha(ficha: FichaMapa): void {
    if (ficha.tipo !== 'buque' || this.detalleAbierto() || this.seleccion()?.id !== ficha.id) return;
    this.seleccion.set(null);
    this.limpiarHistorial();
    this.dibujarFlota();
  }

  /** La ficha del buque lo acompaña y refresca sus datos en cada paso de la simulación. */
  private actualizarFichaBuque(): void {
    const ficha = this.ficha;
    if (ficha?.tipo !== 'buque' || !ficha.buque) return;
    const buque = this.buques.find(item => item.viaje.id === ficha.id);
    if (!buque) return;
    ficha.popup.setLngLat(buque.coord);
    ficha.buque.actualizar(this.datosFichaBuque(buque));
  }

  // ---------- Historial de posiciones ----------

  /** Pide a la API las posiciones guardadas del buque (serie temporal); `silencioso` no borra lo ya dibujado. */
  private async cargarHistorial(id: string, silencioso = false): Promise<void> {
    if (!silencioso) {
      this.historial.set(this.capas().historial ? undefined : null);
      this.dibujarHistorial();
    }
    if (!this.capas().historial) return;
    this.ultimoHistorial = Date.now();
    const puntos = await this.geo.historial(id, this.vida.signal);
    if (this.seleccion()?.id !== id) return;
    this.historial.set(puntos);
    this.dibujarHistorial();
  }

  actualizarHistorial(): void {
    const seleccion = this.seleccion();
    if (seleccion?.tipo === 'buque') void this.cargarHistorial(seleccion.id);
  }

  private limpiarHistorial(): void {
    this.historial.set(null);
    this.dibujarHistorial();
  }

  /** Los puntos llegan en [-180, 180]: se llevan a la copia del mundo de la ruta (desenvuelta) para que no salten. */
  private dibujarHistorial(): void {
    const seleccion = this.seleccion();
    const ruta = seleccion?.tipo === 'buque' ? this.buques.find(item => item.viaje.id === seleccion.id)?.viaje.ruta : undefined;
    const puntos = this.historial() ?? [];
    if (!ruta || !puntos.length) {
      this.fuente('historial')?.setData(vacio);
      return;
    }
    const coords = puntos.map(punto => alinear(ruta, [punto.lng, punto.lat]));
    const rasgos: Feature[] = puntos.map((punto, indice) => ({
      type: 'Feature', properties: { fuente: punto.fuente, registradaEn: punto.registradaEn }, geometry: { type: 'Point', coordinates: coords[indice] },
    }));
    if (coords.length > 1) rasgos.unshift({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
    this.fuente('historial')?.setData({ type: 'FeatureCollection', features: rasgos });
  }

  // ---------- Búsqueda y filtros ----------

  limpiarFiltros(): void {
    this.busqueda.set('');
    this.filtro.set('todos');
    this.filtroTipo.set('todos');
  }

  /** Enter en el buscador abre el primer resultado de la pestaña actual. */
  abrirPrimerResultado(): void {
    if (this.pestana() === 'flota') {
      const primero = this.lista()[0];
      if (primero) this.seleccionarBuque(primero.id);
    } else if (this.pestana() === 'puntos') {
      const primero = this.puntosFiltrados()[0];
      if (primero) this.seleccionarPunto(primero.id);
    }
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
      this.errorFormulario.set(error instanceof ApiError ? error.message : 'No pudimos guardar el punto. Revisa la conexión y vuelve a intentarlo.');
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
      effects: ['Los eventos ya registrados se conservan en la auditoría geográfica.'], accept: 'Eliminar punto', stay: 'Conservar punto', tone: 'danger',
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
      this.errorFormulario.set(error instanceof ApiError ? error.message : 'No pudimos eliminar el punto. Vuelve a intentarlo en unos segundos.');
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
      this.avisar('El punto volvió a su posición', error instanceof ApiError ? error.message : 'No pudimos guardar el cambio. Arrástralo de nuevo.', 'alerta');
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
    this.avisar('Simulación reiniciada', 'Los buques vuelven a su última posición reportada.', 'info');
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
    if (seleccion?.tipo === 'buque' && this.capas().historial && ahora - this.ultimoHistorial > refrescoHistorialMs) {
      void this.cargarHistorial(seleccion.id, true);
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
