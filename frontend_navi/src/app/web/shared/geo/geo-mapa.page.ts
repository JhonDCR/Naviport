import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, viewChild, ViewEncapsulation,
} from '@angular/core';
import { IonIcon } from '@ionic/angular';
import {
  analyticsOutline, arrowUndoOutline, boatOutline, checkmarkOutline, chevronBackOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline,
  closeOutline, compassOutline, contractOutline, createOutline, cubeOutline, expandOutline, eyeOffOutline, eyeOutline, flameOutline, layersOutline,
  locateOutline, pause, play, refreshOutline, scanOutline, searchOutline, shapesOutline, speedometerOutline, trashOutline,
} from 'ionicons/icons';
import type { MapMouseEvent } from 'maplibre-gl';
import { ApiError } from '../api/session-api';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { WebAyudaComponent } from '../ui/web-ayuda.component';
import { WebTheme } from '../ui/web-theme';
import { GeoAvisos } from './geo-avisos';
import { crearBuque } from './geo-buque';
import { GeoCapaCalor } from './geo-capa-calor';
import { GeoCapaFlota } from './geo-capa-flota';
import { GeoCapaPuntos } from './geo-capa-puntos';
import { nivelesCarga, type NivelCarga } from './geo-carga';
import { etiquetasFigura, formatoArea, formatoKm, medirAnillo, tiposFigura, type Figura } from './geo-dibujo';
import { GeoEdicion } from './geo-edicion';
import { GeoEstado } from './geo-estado';
import { agregarCapas, aplicarBase, aplicarPaleta, coloresEstado, coloresTipo, vistaCorredor, type Base } from './geo-estilo';
import { GeoEtiquetas } from './geo-etiquetas';
import { GeoFichasMapa } from './geo-fichas-mapa';
import { GeoHistorial } from './geo-historial';
import { GeoLienzo } from './geo-lienzo';
import { etiquetasImagen, imagenDe, imagenesLugar, rutaImagen } from './geo-lugares';
import { GeoMedicion } from './geo-medicion';
import { GeoPanel } from './geo-panel';
import { GeoPruebaCarga } from './geo-prueba-carga';
import { GeoRegistro } from './geo-registro';
import { GeoSimulador, type Velocidad } from './geo-simulador';
import { GeoTelemetria } from './geo-telemetria';
import { coordTexto, fechaTexto } from './geo-textos';
import { GeoTrazo } from './geo-trazo';
import {
  ayudasCapa, capasMapa, estadosMapa, etiquetasCapa, etiquetasEstado, etiquetasEvento, etiquetasTipo, filtrosEvento, tiposPunto,
  type CapaMapa, type Coordenada, type EventoGeo, type FiltroEvento, type GeoPunto, type TipoPunto,
} from './geo.models';
import { GeoService } from './geo.service';

const mide = (consulta: string): boolean => typeof matchMedia === 'function' && matchMedia(consulta).matches;

/**
 * Mapa táctico de Gerencia y Administración: flota en vivo sobre MapLibre (2D/3D), rutas, geocercas y puntos editables,
 * telemetría con Turf y un simulador que reporta posiciones a la API (Redis) y eventos de geocerca (MongoDB).
 *
 * La pantalla solo coordina: cada responsabilidad vive en su pieza (`providers`), y todas comparten `GeoEstado`.
 */
@Component({
  selector: 'app-geo-mapa-page',
  templateUrl: './geo-mapa.page.html',
  styleUrl: './geo-mapa.page.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [WebAyudaComponent, ConfirmDialogComponent, IonIcon],
  providers: [
    GeoEstado, GeoLienzo, GeoPanel, GeoAvisos, GeoEtiquetas, GeoCapaPuntos, GeoCapaFlota, GeoCapaCalor, GeoHistorial, GeoTelemetria, GeoFichasMapa,
    GeoMedicion, GeoTrazo, GeoPruebaCarga, GeoSimulador, GeoRegistro, GeoEdicion,
  ],
})
export class GeoMapaPage {
  private readonly geo = inject(GeoService);
  private readonly tema = inject(WebTheme);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly contenedorMapa = viewChild.required<ElementRef<HTMLElement>>('mapa');
  private readonly confirmacion = viewChild.required(ConfirmDialogComponent);

  // Piezas del geovisor
  private readonly lienzo = inject(GeoLienzo);
  private readonly etiquetas = inject(GeoEtiquetas);
  private readonly capaPuntos = inject(GeoCapaPuntos);
  private readonly capaFlota = inject(GeoCapaFlota);
  private readonly fichas = inject(GeoFichasMapa);
  private readonly telemetria = inject(GeoTelemetria);
  readonly datos = inject(GeoEstado);
  readonly panel = inject(GeoPanel);
  readonly calor = inject(GeoCapaCalor);
  readonly historial = inject(GeoHistorial);
  readonly medicion = inject(GeoMedicion);
  readonly trazo = inject(GeoTrazo);
  readonly simulador = inject(GeoSimulador);
  readonly registro = inject(GeoRegistro);
  readonly edicion = inject(GeoEdicion);
  readonly avisos = inject(GeoAvisos);

  // Textos, colores y opciones de la plantilla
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
  readonly fecha = fechaTexto;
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

  // Vista
  /** En pantallas estrechas el panel cubre el mapa: empieza cerrado y se cierra al elegir un buque o punto. */
  private readonly estrecho = mide('(max-width: 900px)');
  readonly modo = this.datos.modo;
  readonly esAdmin = this.datos.esAdmin;
  readonly cargando = signal(true);
  readonly error = signal('');
  readonly flotaDemo = signal(false);
  readonly panelAbierto = signal(!this.estrecho);
  /** Portátiles y pantallas medianas: la leyenda empieza plegada. */
  readonly leyendaAbierta = signal(!mide('(max-width: 1280px)'));
  readonly simuladorAbierto = signal(this.modo === 'gerente');
  readonly base = signal<Base>('neutro');
  readonly nautica = signal(false);
  readonly tresD = signal(false);
  readonly enfoque = signal(false);
  private panelAntesDeEnfoque = true;

  readonly buqueSeleccionado = computed(() => {
    this.datos.version();
    const seleccion = this.datos.seleccion();
    const buque = seleccion?.tipo === 'buque' && this.datos.detalleAbierto() ? this.datos.buque(seleccion.id) : undefined;
    return buque ? this.telemetria.detalle(buque) : null;
  });

  readonly textoHistorial = computed(() => {
    const puntos = this.historial.puntos();
    if (!this.datos.capas().historial) return 'Capa apagada en «Capas».';
    if (puntos === undefined) return 'Consultando…';
    if (puntos === null) return this.buqueSeleccionado()?.demo ? 'La flota de demostración no guarda posiciones.' : 'No pudimos consultar el historial.';
    if (!puntos.length) return 'Aún no hay posiciones guardadas. Con la simulación en marcha se guarda una por minuto.';
    return `${puntos.length} ${puntos.length === 1 ? 'posición' : 'posiciones'} desde ${fechaTexto(puntos[0].registradaEn)}`;
  });

  readonly puntoSeleccionado = computed(() => {
    const seleccion = this.datos.seleccion();
    return seleccion?.tipo === 'punto' ? this.datos.punto(seleccion.id) ?? null : null;
  });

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

  private readonly herramientaAbierta = computed(() => this.medicion.activa() || this.trazo.tipo() !== null);

  constructor() {
    this.conectarPiezas();
    inject(DestroyRef).onDestroy(() => {
      if (document.fullscreenElement === this.host.nativeElement) void document.exitFullscreen().catch(() => undefined);
    });
    afterNextRender(() => this.crearMapa());
    // El mapa base «Neutro» y los trazos siguen al tema del panel (gris claro u oscuro, sin tinte azul).
    effect(() => {
      const oscuro = this.tema.dark();
      const { mapa, listo } = this.lienzo;
      if (!mapa || !listo) return;
      aplicarBase(mapa, this.base(), oscuro);
      aplicarPaleta(mapa, oscuro);
    });
    effect(() => this.lienzo.fijarCursor(this.datos.editando() || this.herramientaAbierta() ? 'crosshair' : ''));
    void this.cargar();
  }

  /** Lo que ocurre al pulsar o mover un elemento del mapa depende de la herramienta abierta: lo decide la pantalla. */
  private conectarPiezas(): void {
    this.capaFlota.alPulsar = id => { if (!this.herramientaAbierta()) this.abrirFichaBuque(id); };
    this.capaFlota.alDibujar = () => this.fichas.actualizarBuque();
    this.capaPuntos.alPulsar = id => {
      if (this.datos.editando()) this.seleccionarPunto(id);
      else this.fichas.abrirPunto(id, () => this.seleccionarPunto(id));
    };
    this.capaPuntos.alSoltar = (id, posicion) => void this.edicion.mover(id, posicion);
  }

  // ---------- Carga ----------

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set('');
    const { vida } = this.datos;
    try {
      const [puntos, flota, catalogo, eventos] = await Promise.all([
        this.geo.puntos(vida), this.geo.flota(vida), this.geo.catalogo(vida), this.geo.eventos(vida),
      ]);
      if (vida.aborted) return;
      this.datos.puntos.set(puntos.puntos);
      this.datos.catalogo.set(catalogo);
      this.datos.eventos.set(eventos);
      this.datos.enLinea.set(puntos.enLinea && flota.enLinea);
      this.flotaDemo.set(flota.viajes.some(viaje => viaje.demo));
      this.datos.contenedores = flota.contenedores;
      this.datos.buques = flota.viajes.map(viaje => crearBuque(viaje, puntos.puntos));
      this.datos.flotaCambio();
      this.dibujarTodo();
      void this.registro.contarDesvios();
    } catch (error) {
      if (!vida.aborted) this.error.set(error instanceof ApiError ? error.message : 'No pudimos cargar la flota ni los puntos. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.cargando.set(false);
    }
  }

  // ---------- Mapa ----------

  private crearMapa(): void {
    const mapa = this.lienzo.crear(this.contenedorMapa().nativeElement);
    mapa.on('load', () => {
      agregarCapas(mapa, this.datos.capas());
      this.fichas.conectar();
      aplicarBase(mapa, this.base(), this.tema.dark());
      aplicarPaleta(mapa, this.tema.dark());
      this.lienzo.listo = true;
      this.dibujarTodo();
    });
    mapa.on('click', evento => this.clicEnMapa(evento));
    mapa.on('pitchend', () => this.tresD.set(mapa.getPitch() > 5));
    mapa.on('move', () => this.etiquetas.programar());
    mapa.on('mousemove', evento => this.moverPuntero([evento.lngLat.lng, evento.lngLat.lat]));
    mapa.on('mousedown', evento => this.trazo.iniciarArrastre(evento));
    mapa.on('mouseup', evento => this.trazo.terminarArrastre(evento));
    mapa.on('dblclick', evento => {
      if (this.trazo.tipo() !== 'poligono') return;
      evento.preventDefault();
      this.trazo.cerrarPoligono();
    });
  }

  /** Dibuja todas las capas y encuadra el corredor; no hace nada hasta que haya mapa y estilo. */
  private dibujarTodo(): void {
    const { mapa, listo } = this.lienzo;
    if (!mapa || !listo) return;
    this.capaPuntos.dibujar();
    this.capaPuntos.dibujarCatalogo();
    this.capaFlota.dibujar();
    this.capaFlota.dibujarCorredores();
    this.trazo.dibujarFiguras();
    this.lienzo.aplicarCapas(this.datos.capas());
    this.calor.dibujar();
    mapa.fitBounds(vistaCorredor, { padding: { top: 70, bottom: 90, left: 40, right: 60 }, duration: 0 });
  }

  private moverPuntero(coord: Coordenada): void {
    if (this.medicion.activa()) this.medicion.moverPuntero(coord);
    else if (this.trazo.tipo()) this.trazo.moverPuntero(coord);
  }

  private clicEnMapa(evento: MapMouseEvent): void {
    const coord: Coordenada = [evento.lngLat.lng, evento.lngLat.lat];
    if (this.trazo.tipo()) this.trazo.clic(coord);
    else if (this.medicion.activa()) this.medicion.agregar(coord);
    else if (this.datos.editando()) this.edicion.nuevo(coord);
    else if (this.datos.seleccion() && !this.datos.borrador()) this.cerrarDetalle();
  }

  // ---------- Barra de herramientas y capas ----------

  cambiarBase(base: Base): void {
    this.base.set(base);
    const { mapa, listo } = this.lienzo;
    if (mapa && listo) aplicarBase(mapa, base, this.tema.dark());
  }

  alternarCapa(capa: CapaMapa): void {
    this.datos.capas.update(actual => ({ ...actual, [capa]: !actual[capa] }));
    this.lienzo.aplicarCapas(this.datos.capas());
    if (!this.datos.capas()[capa]) return;
    if (capa === 'calor') void this.calor.cargar();
    if (capa === 'historial') this.historial.actualizar();
  }

  alternarNautica(): void {
    this.nautica.update(valor => !valor);
    if (this.lienzo.listo) this.lienzo.mapa?.setLayoutProperty('carta-nautica', 'visibility', this.nautica() ? 'visible' : 'none');
    if (this.nautica()) this.avisos.avisar('Carta náutica activa', 'Las balizas y boyas de OpenSeaMap aparecen al acercar el mapa (zoom 9 o más).', 'info');
  }

  alternar3D(): void {
    const tres = !this.tresD();
    this.tresD.set(tres);
    this.lienzo.mapa?.easeTo({ pitch: tres ? 55 : 0, bearing: tres ? -18 : 0, duration: 900 });
  }

  // Medir, dibujar y editar se excluyen: abrir una cierra las otras.

  alternarMedicion(): void {
    this.medicion.activa.update(valor => !valor);
    this.datos.editando.set(false);
    if (this.trazo.tipo()) this.trazo.salir();
    if (this.medicion.activa()) this.leyendaAbierta.set(false);
    this.medicion.limpiar();
    this.capaPuntos.dibujar();
  }

  alternarEdicion(): void {
    this.datos.editando.update(valor => !valor);
    this.medicion.activa.set(false);
    if (this.trazo.tipo()) this.trazo.salir();
    this.medicion.limpiar();
    if (!this.datos.editando()) this.edicion.cancelar();
    this.capaPuntos.dibujar();
    if (this.datos.editando()) this.avisos.avisar('Edición activa', 'Haz clic en el mapa para colocar un punto o arrastra uno existente para moverlo.', 'info');
  }

  alternarDibujo(): void {
    if (this.trazo.tipo()) {
      this.trazo.salir();
      return;
    }
    this.medicion.activa.set(false);
    this.medicion.limpiar();
    if (this.datos.editando()) this.alternarEdicion();
    this.leyendaAbierta.set(false);
    this.trazo.elegir('circulo');
  }

  usarComoGeocerca(figura: Figura): void {
    const zona = this.edicion.zonaDe(figura);
    if (figura.tipo !== 'circulo' && !zona) {
      this.trazo.error.set('La figura cruza el antimeridiano (180°): dibújala a un solo lado para usarla como geocerca.');
      return;
    }
    this.trazo.salir();
    this.edicion.nuevoDesdeFigura(figura, zona);
  }

  recentrar(): void {
    const { mapa } = this.lienzo;
    mapa?.fitBounds(vistaCorredor, { padding: this.margenLibre(), bearing: 0, pitch: mapa.getPitch(), duration: 900 });
  }

  // ---------- Enfoque (pantalla completa) y teclado ----------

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
    if (evento.key === 'Escape') this.cancelarLoActivo();
    else if (evento.key === 'Backspace' || evento.key === 'Delete') this.deshacerUltimo(evento);
    else if (evento.key === 'Enter' && this.trazo.tipo() === 'poligono') this.trazo.cerrarPoligono();
  }

  /** Esc retira una sola cosa por pulsación, de la más reciente a la más general. */
  private cancelarLoActivo(): void {
    if (this.trazo.tipo() && this.trazo.vertices().length) this.trazo.cancelar();
    else if (this.trazo.tipo()) this.trazo.salir();
    else if (this.medicion.activa()) this.alternarMedicion();
    else if (this.fichas.abierta) this.fichas.cerrar();
    else if (this.datos.seleccion() && !this.datos.borrador()?.id && !this.edicion.guardando()) this.cerrarDetalle();
    else if (this.enfoque() && !document.fullscreenElement) void this.alternarEnfoque();
  }

  private deshacerUltimo(evento: KeyboardEvent): void {
    if (this.trazo.tipo() && this.trazo.vertices().length) {
      evento.preventDefault();
      this.trazo.deshacerVertice();
    } else if (this.medicion.activa() && this.medicion.puntos().length) {
      evento.preventDefault();
      this.medicion.deshacer();
    }
  }

  // ---------- Selección ----------

  /**
   * Selecciona un buque: resalta su ruta, pide su historial y, con `detalle`, abre la ficha lateral y lo sigue.
   * `volar` centra el mapa en él (desde la lista; en un clic sobre el mapa el buque ya está a la vista).
   */
  seleccionarBuque(id: string, { detalle = true, volar = true } = {}): void {
    this.edicion.cancelar();
    const anterior = this.datos.seleccion();
    this.datos.seleccion.set({ tipo: 'buque', id });
    this.datos.detalleAbierto.set(detalle);
    this.simulador.seguir.set(detalle);
    if (detalle) this.fichas.cerrar();
    if (detalle && this.estrecho) this.panelAbierto.set(false);
    const buque = this.datos.buque(id);
    if (volar && buque) this.lienzo.volar(buque.coord, 4.2);
    if (anterior?.id !== id) void this.historial.cargar(id);
    this.dibujarSeleccion();
  }

  /** Clic en un buque del mapa: ficha flotante con lo esencial y su ruta resaltada, sin abrir la ficha lateral. */
  private abrirFichaBuque(id: string): void {
    const buque = this.datos.buque(id);
    if (!buque || (this.datos.detalleAbierto() && this.datos.seleccion()?.id === id)) return;
    this.seleccionarBuque(id, { detalle: false, volar: false });
    this.fichas.abrirBuque(buque, [
      { texto: 'Centrar ruta', alPulsar: () => this.centrarRuta(id) },
      { texto: 'Ver detalle', principal: true, alPulsar: () => this.seleccionarBuque(id, { volar: false }) },
    ]);
  }

  seleccionarPunto(id: string): void {
    const punto = this.datos.punto(id);
    if (!punto) return;
    this.fichas.cerrar();
    this.datos.seleccion.set({ tipo: 'punto', id });
    this.datos.detalleAbierto.set(true);
    this.historial.limpiar();
    if (this.estrecho) this.panelAbierto.set(false);
    this.edicion.editar(punto);
    this.lienzo.volar([punto.lng, punto.lat], 5);
    this.dibujarSeleccion();
  }

  cerrarDetalle(): void {
    this.edicion.cancelar();
    this.fichas.cerrar();
    this.datos.seleccion.set(null);
    this.datos.detalleAbierto.set(false);
    this.historial.limpiar();
    this.dibujarSeleccion();
  }

  private dibujarSeleccion(): void {
    this.capaFlota.dibujar();
    this.capaPuntos.dibujar();
  }

  /** Enter en el buscador abre el primer resultado de la pestaña actual. */
  abrirPrimerResultado(): void {
    if (this.panel.pestana() === 'flota') {
      const primero = this.panel.lista()[0];
      if (primero) this.seleccionarBuque(primero.id);
    } else if (this.panel.pestana() === 'puntos') {
      const primero = this.panel.puntosFiltrados()[0];
      if (primero) this.seleccionarPunto(primero.id);
    }
  }

  /** Encuadra toda la ruta del buque, dejando sitio a la ficha lateral si está abierta. */
  centrarRuta(id: string): void {
    const ruta = this.datos.buque(id)?.viaje.ruta;
    if (!ruta?.length || !this.lienzo.mapa) return;
    this.simulador.seguir.set(false);
    this.lienzo.encuadrar(ruta, { padding: this.margenLibre(), maxZoom: 7, duration: 900 });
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

  // ---------- Puntos y eventos ----------

  guardarPunto(): Promise<void> {
    return this.edicion.guardar(id => this.seleccionarPunto(id));
  }

  async eliminarSeleccion(): Promise<void> {
    const punto = this.puntoSeleccionado();
    if (!punto) return;
    const aceptado = await this.confirmacion().ask({
      title: `¿Eliminar «${punto.nombre}»?`, message: 'El punto y su geocerca dejarán de verse en los mapas de Gerencia y Administración.',
      effects: ['Los eventos ya registrados se conservan en la auditoría geográfica.'], accept: 'Eliminar punto', stay: 'Conservar punto', tone: 'danger',
    });
    if (aceptado) await this.edicion.eliminar(punto);
  }

  verDesvios(): void {
    this.panel.pestana.set('eventos');
    this.registro.filtrar('alertas');
  }

  irAEvento(evento: EventoGeo): void {
    if (!this.lienzo.mapa || evento.lat === null || evento.lng === null) return;
    if (this.estrecho) this.panelAbierto.set(false);
    this.registro.localizar(evento);
  }

  /** Un campo numérico vacío no es 0: se valida como «falta». */
  numero(valor: string): number {
    return valor.trim() === '' ? Number.NaN : Number(valor);
  }

  formatoCoord(punto: GeoPunto): string {
    return coordTexto([punto.lng, punto.lat]);
  }
}
