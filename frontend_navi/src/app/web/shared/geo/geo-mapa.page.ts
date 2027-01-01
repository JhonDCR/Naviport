import {
  afterNextRender, Component, computed, DestroyRef, effect, ElementRef, HostListener, inject, signal, untracked, viewChild, ViewEncapsulation,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import {
  addOutline, analyticsOutline, chevronBackOutline, closeOutline, contractOutline, downloadOutline, expandOutline, layersOutline, listOutline, navigateOutline, pause, play,
  searchOutline, swapVerticalOutline,
} from 'ionicons/icons';
import { LngLatBounds, Popup, type MapMouseEvent } from 'maplibre-gl';
import { ApiError } from '../api/session-api';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { WebAyudaComponent } from '../ui/web-ayuda.component';
import { WebTheme } from '../ui/web-theme';
import { FichaBuqueComponent } from './ficha-buque.component';
import { FichaPuertoComponent } from './ficha-puerto.component';
import { FormularioZonaComponent } from './formulario-zona.component';
import { descargarFlota } from './flota-excel';
import { GeoAvisos } from './geo-avisos';
import { GeoCapaFlota } from './geo-capa-flota';
import { GeoCapaPuntos } from './geo-capa-puntos';
import { GeoEdicion } from './geo-edicion';
import { GeoEstado, type Seleccion } from './geo-estado';
import { agregarCapas, aplicarBase, capasDeGrupo, coloresEstado, coloresMar, coloresTipo, type Base } from './geo-estilo';
import { GeoEtiquetas, zoomMuelle } from './geo-etiquetas';
import { GeoLienzo } from './geo-lienzo';
import { imagenDe, rutaImagen } from './geo-lugares';
import { kmAMillas, tramos } from './geo-math';
import { GeoMedicion } from './geo-medicion';
import { GeoPanel, type FiltroFlota } from './geo-panel';
import { GeoPlanificador } from './geo-planificador';
import { GeoRegistro } from './geo-registro';
import { diaHoraTexto, diaMesTexto, duracion, entero, fechaTexto, haceCuanto, metros } from './geo-textos';
import { GeoTiempo, type Ritmo } from './geo-tiempo';
import { formasZona, GeoTrazo, type FormaZona } from './geo-trazo';
import {
  capasMapa, estadosMapa, estadosMar, etiquetasCapa, etiquetasEstado, etiquetasEvento, etiquetasMar, etiquetasTipo, filtrosEvento,
  type CapaMapa, type Coordenada, type EventoGeo, type FiltroEvento, type ViajeMapa,
} from './geo.models';
import { GeoService } from './geo.service';

const refrescoMs = 60_000;
const climaCadaMs = 30 * 60_000;
const mide = (consulta: string): boolean => typeof matchMedia === 'function' && matchMedia(consulta).matches;

/**
 * Mapa en vivo de Gerencia y Administración: dónde está cada buque, cuándo llega, qué mar le espera y qué espera cada puerto.
 * La pantalla solo coordina: cada responsabilidad vive en su pieza (`providers`) y todas comparten `GeoEstado`.
 */
@Component({
  selector: 'app-geo-mapa-page',
  templateUrl: './geo-mapa.page.html',
  styleUrl: './geo-mapa.page.scss',
  encapsulation: ViewEncapsulation.None,
  imports: [WebAyudaComponent, ConfirmDialogComponent, IonIcon, FichaBuqueComponent, FichaPuertoComponent, FormularioZonaComponent],
  providers: [
    GeoEstado, GeoLienzo, GeoTiempo, GeoPanel, GeoAvisos, GeoEtiquetas, GeoCapaPuntos, GeoCapaFlota, GeoMedicion, GeoTrazo, GeoRegistro, GeoEdicion, GeoPlanificador,
  ],
})
export class GeoMapaPage {
  private readonly geo = inject(GeoService);
  private readonly tema = inject(WebTheme);
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly contenedorMapa = viewChild.required<ElementRef<HTMLElement>>('mapa');
  private readonly confirmacion = viewChild.required(ConfirmDialogComponent);

  private readonly lienzo = inject(GeoLienzo);
  private readonly etiquetas = inject(GeoEtiquetas);
  private readonly capaPuntos = inject(GeoCapaPuntos);
  private readonly capaFlota = inject(GeoCapaFlota);
  readonly datos = inject(GeoEstado);
  readonly tiempo = inject(GeoTiempo);
  readonly panel = inject(GeoPanel);
  readonly medicion = inject(GeoMedicion);
  readonly trazo = inject(GeoTrazo);
  readonly registro = inject(GeoRegistro);
  readonly edicion = inject(GeoEdicion);
  readonly plan = inject(GeoPlanificador);
  readonly avisos = inject(GeoAvisos);

  readonly icons = {
    addOutline, analyticsOutline, chevronBackOutline, closeOutline, contractOutline, downloadOutline, expandOutline, layersOutline, listOutline, navigateOutline, pause, play,
    searchOutline, swapVerticalOutline,
  };
  readonly estados = estadosMapa;
  readonly etiquetasEstado = etiquetasEstado;
  readonly etiquetasTipo = etiquetasTipo;
  readonly etiquetasEvento = etiquetasEvento;
  readonly coloresEstado = coloresEstado;
  readonly coloresTipo = coloresTipo;
  readonly mares = estadosMar;
  readonly etiquetasMar = etiquetasMar;
  readonly coloresMar = coloresMar;
  readonly capas = capasMapa;
  readonly etiquetasCapa = etiquetasCapa;
  readonly filtrosEvento = filtrosEvento;
  readonly clavesFiltroEvento = Object.keys(filtrosEvento) as FiltroEvento[];
  readonly formas = formasZona;
  readonly clavesForma = Object.keys(formasZona) as FormaZona[];
  readonly ritmos: readonly { clave: Ritmo; nombre: string }[] = [{ clave: 'normal', nombre: 'Normal' }, { clave: 'rapido', nombre: 'Rápido' }];
  readonly fecha = fechaTexto;
  readonly dia = diaMesTexto;
  readonly duracion = duracion;
  readonly imagen = imagenDe;
  readonly rutaImagen = rutaImagen;

  /** En pantallas estrechas el panel cubre el mapa: empieza cerrado y se cierra al elegir algo. */
  private readonly estrecho = mide('(max-width: 900px)');
  readonly cargando = signal(true);
  readonly error = signal('');
  /** La última actualización falló: se siguen viendo los datos anteriores. */
  readonly sinConexion = signal(false);
  readonly panelAbierto = signal(!this.estrecho);
  readonly capasAbiertas = signal(false);
  readonly base = signal<Base>('mapa');
  readonly globo = signal(false);
  readonly enfoque = signal(false);
  readonly descargando = signal(false);
  private panelAntesDeEnfoque = true;
  private readonly mapaListo = signal(false);
  private globito?: Popup;
  private climaPedido = 0;

  readonly filtros = computed<readonly { clave: FiltroFlota; nombre: string; total: number }[]>(() => {
    const conteos = this.panel.conteos();
    return [
      { clave: 'todos', nombre: 'Todos', total: conteos.todos }, { clave: 'revisar', nombre: 'Por revisar', total: conteos.revisar },
      ...estadosMapa.map(clave => ({ clave, nombre: etiquetasEstado[clave], total: conteos[clave] })),
    ];
  });
  readonly actualizado = computed(() => this.sinConexion() ? `Sin conexión. Datos de ${haceCuanto(this.datos.ahora(), Date.now())}` : `Actualizado a las ${fechaTexto(this.datos.ahora()).split(', ').pop()}`);
  readonly hayDetalle = computed(() => !!this.datos.buqueActivo() || !!this.datos.puertoActivo() || !!this.datos.puntoActivo() || !!this.datos.borrador());
  readonly plazoPlan = computed(() => {
    const r = this.plan.resultado();
    return r ? { distancia: `${entero.format(r.km)} km (${entero.format(kmAMillas(r.km))} millas náuticas)`, tiempo: duracion(r.horas), llegada: diaHoraTexto(r.llegada) } : null;
  });

  constructor() {
    this.conectarPiezas();
    const destruir = inject(DestroyRef);
    const reloj = setInterval(() => { if (!document.hidden && !this.cargando()) void this.cargar(); }, refrescoMs);
    destruir.onDestroy(() => {
      clearInterval(reloj);
      if (document.fullscreenElement === this.host.nativeElement) void document.exitFullscreen().catch(() => undefined);
    });
    afterNextRender(() => this.crearMapa());

    // Cada capa se redibuja cuando cambia algo de lo que muestra.
    effect(() => {
      if (!this.mapaListo()) return;
      this.datos.viajes(); this.datos.clima(); this.datos.seleccion(); this.tiempo.momento(); this.panel.visibles();
      untracked(() => {
        this.capaFlota.dibujar();
        this.acompanar();
      });
    });
    effect(() => {
      if (!this.mapaListo()) return;
      this.datos.puntos(); this.datos.puertos(); this.datos.seleccion(); this.datos.editando(); this.datos.capas();
      untracked(() => this.capaPuntos.dibujar());
    });
    effect(() => {
      if (!this.mapaListo()) return;
      for (const [capa, visible] of Object.entries(this.datos.capas()) as [CapaMapa, boolean][]) this.lienzo.mostrarCapas(capasDeGrupo[capa], visible);
    });
    effect(() => {
      const [base, oscuro, mapa] = [this.base(), this.tema.dark(), this.mapaListo() ? this.lienzo.mapa : undefined];
      if (mapa) aplicarBase(mapa, base, oscuro);
    });
    effect(() => { if (this.mapaListo()) this.lienzo.fijarGlobo(this.globo()); });
    effect(() => {
      const eligiendo = this.trazo.forma() !== null || this.medicion.activa();
      if (this.mapaListo()) this.lienzo.fijarCursor(eligiendo ? 'crosshair' : '');
    });
    void this.cargar(true);
  }

  private conectarPiezas(): void {
    const libre = () => !this.medicion.activa() && this.trazo.forma() === null;
    this.capaFlota.alPulsar = id => {
      const grupo = this.etiquetas.grupos.get(id);
      if (grupo) this.abrirGrupo(grupo);
      else if (libre()) this.elegir({ tipo: 'buque', id }, { volar: false });
    };
    this.capaFlota.alPasar = id => this.mostrarBuque(id);
    this.capaPuntos.alPulsar = (tipo, id) => { if (libre() || tipo === 'punto') this.elegir({ tipo, id }, { volar: false }); };
    this.capaPuntos.alPasar = id => this.mostrarPuerto(id);
    this.capaPuntos.alSoltar = (id, posicion) => void this.edicion.mover(id, posicion);
    this.trazo.alTerminar = zona => {
      const problema = this.edicion.nueva(zona);
      if (problema) this.trazo.error.set(problema);
      else this.cerrarHerramientas();
    };
  }

  // ---------- Datos ----------

  async cargar(primera = false): Promise<void> {
    const { vida } = this.datos;
    this.cargando.set(true);
    try {
      const [panorama, puntos] = await Promise.all([this.geo.panorama(vida), this.geo.puntos(vida)]);
      if (vida.aborted) return;
      this.datos.ahora.set(panorama.generado);
      this.datos.viajes.set(panorama.viajes);
      this.datos.puertos.set(panorama.puertos);
      // Un punto a medio editar no se pisa con lo que llega del servidor.
      if (!this.datos.borrador()) this.datos.puntos.set(puntos);
      this.error.set('');
      this.sinConexion.set(false);
      if (this.panel.pestana() === 'registro') void this.registro.refrescar();
      void this.cargarClima();
      if (primera) this.abrirDesdeDireccion();
      if (primera) this.verTodo(0);
    } catch (error) {
      if (vida.aborted) return;
      if (this.datos.viajes().length) this.sinConexion.set(true);
      else this.error.set(error instanceof ApiError && error.status ? error.message : 'No pudimos cargar el mapa. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.cargando.set(false);
    }
  }

  private async cargarClima(): Promise<void> {
    if (Date.now() - this.climaPedido < climaCadaMs) return;
    this.climaPedido = Date.now();
    const clima = await this.geo.clima(this.datos.viajes(), this.datos.vida);
    if (this.datos.vida.aborted) return;
    this.datos.clima.set(clima);
    // Si el servicio no respondió se reintenta en la próxima actualización.
    if (!clima.disponible) this.climaPedido = 0;
  }

  /** `?buque=CÓDIGO` abre ese buque: la dirección se puede guardar o compartir. */
  private abrirDesdeDireccion(): void {
    const codigo = this.ruta.snapshot.queryParamMap.get('buque');
    const viaje = codigo ? this.datos.viajes().find(item => item.codigo === codigo) : undefined;
    if (viaje) this.datos.seleccion.set({ tipo: 'buque', id: viaje.id });
  }

  // ---------- Mapa ----------

  private crearMapa(): void {
    const mapa = this.lienzo.crear(this.contenedorMapa().nativeElement);
    mapa.on('load', () => {
      agregarCapas(mapa);
      this.lienzo.listo = true;
      this.mapaListo.set(true);
      this.verTodo(0);
    });
    mapa.on('click', evento => this.clicEnMapa(evento));
    mapa.on('move', () => this.etiquetas.programar());
    mapa.on('mousemove', evento => {
      const coord: Coordenada = [evento.lngLat.lng, evento.lngLat.lat];
      if (this.medicion.activa()) this.medicion.dibujar(coord);
      else if (this.trazo.forma()) this.trazo.mover(coord);
    });
    mapa.on('mousedown', evento => this.trazo.pulsar(evento));
    mapa.on('mouseup', () => this.trazo.soltar());
    mapa.on('dblclick', evento => {
      if (this.trazo.forma() !== 'contorno') return;
      evento.preventDefault();
      this.trazo.cerrar();
    });
    mapa.on('mousemove', 'clima', evento => {
      const p = evento.features?.[0]?.properties as { hora: number; olasM: number; vientoNudos: number; estado: keyof typeof etiquetasMar } | undefined;
      if (p) this.mostrarGlobito([evento.lngLat.lng, evento.lngLat.lat], `Mar ${etiquetasMar[p.estado].toLowerCase()}`, [diaHoraTexto(p.hora), `Olas de ${metros(p.olasM)}, viento de ${p.vientoNudos} nudos`]);
    });
    mapa.on('mouseleave', 'clima', () => this.globito?.remove());
  }

  private clicEnMapa(evento: MapMouseEvent): void {
    const coord: Coordenada = [evento.lngLat.lng, evento.lngLat.lat];
    this.capasAbiertas.set(false);
    if (this.trazo.forma()) this.trazo.clic(coord);
    else if (this.medicion.activa()) this.medicion.agregar(coord);
    else if (this.datos.seleccion() && !this.datos.borrador()) this.cerrarDetalle();
  }

  private mostrarGlobito(coord: Coordenada, titulo: string, lineas: readonly string[]): void {
    if (!this.lienzo.mapa || this.estrecho) return;
    const caja = document.createElement('div');
    for (const [i, texto] of [titulo, ...lineas].entries()) {
      const linea = document.createElement(i ? 'span' : 'strong');
      linea.textContent = texto;
      caja.append(linea);
    }
    this.globito?.remove();
    this.globito = new Popup({ closeButton: false, closeOnClick: false, offset: 20, className: 'geo-globito' }).setLngLat(coord).setDOMContent(caja).addTo(this.lienzo.mapa);
  }

  /** Un grupo se acerca hasta que sus buques se separan. */
  private abrirGrupo(ids: readonly string[]): void {
    const lugares = ids.flatMap(id => {
      const viaje = this.datos.viaje(id);
      return viaje ? [this.tiempo.situacion(viaje).coord] : [];
    });
    this.globito?.remove();
    if (lugares.length) this.lienzo.encuadrar(lugares, { padding: this.margenLibre(), maxZoom: zoomMuelle + 1, duration: 900 });
  }

  private mostrarBuque(id: string | null): void {
    const grupo = id ? this.etiquetas.grupos.get(id) : undefined;
    if (grupo) {
      const juntos = grupo.flatMap(otro => this.datos.viaje(otro) ?? []);
      this.mostrarGlobito(this.tiempo.situacion(juntos[0]).coord, `${juntos.length} buques aquí`, juntos.map(viaje => `${viaje.buque.nombre} → ${viaje.destino.ciudad}`));
      return;
    }
    const viaje = id ? this.datos.viaje(id) : undefined;
    if (!viaje || this.datos.seleccion()?.id === id) { this.globito?.remove(); return; }
    this.mostrarGlobito(this.tiempo.situacion(viaje).coord, viaje.buque.nombre, [
      `${viaje.origen.ciudad} → ${viaje.destino.ciudad}`, viaje.llegadaCalculada ? `Llegada: ${fechaTexto(viaje.llegadaCalculada)}` : etiquetasEstado[viaje.estado],
    ]);
  }

  private mostrarPuerto(id: string | null): void {
    const puerto = id ? this.datos.puertos().find(item => item.id === id) : undefined;
    if (!puerto || this.datos.seleccion()?.id === id) { this.globito?.remove(); return; }
    this.mostrarGlobito([puerto.lng, puerto.lat], puerto.ciudad, [this.resumenPuerto(puerto.llegan.length, puerto.salen.length)]);
  }

  resumenPuerto(llegan: number, salen: number): string {
    const partes = [llegan && `${llegan} ${llegan === 1 ? 'llega' : 'llegan'}`, salen && `${salen} ${salen === 1 ? 'sale' : 'salen'}`].filter(Boolean);
    return partes.join(', ') || 'Sin movimiento';
  }

  /** Mientras corre el tiempo, el mapa acompaña al buque elegido. */
  private acompanar(): void {
    const viaje = this.datos.buqueActivo();
    const { mapa } = this.lienzo;
    if (viaje && mapa && this.tiempo.reproduciendo()) mapa.easeTo({ center: this.tiempo.situacion(viaje).coord, offset: this.lienzo.corrimiento(true), duration: 120, easing: t => t });
  }

  /** Encuadra toda la flota (o la selección, si se entró con un buque en la dirección). */
  verTodo(duracionMs = 900): void {
    if (!this.lienzo.listo) return;
    const elegido = this.datos.buqueActivo();
    const viajes = elegido && !duracionMs ? [elegido] : this.datos.activos();
    if (viajes.length) this.lienzo.encuadrar(viajes.flatMap(viaje => this.porRecorrer(viaje)), { padding: this.margenLibre(), maxZoom: 6, duration: duracionMs });
    else this.lienzo.mapa?.fitBounds(new LngLatBounds([-240, -18], [-62, 40]), { padding: 40, duration: duracionMs });
  }

  /** Dónde está y lo que le falta: lo ya navegado alejaría la vista sin aportar. */
  private porRecorrer(viaje: ViajeMapa): Coordenada[] {
    return [viaje.posicion.coord, ...tramos(viaje.ruta, viaje.recorridoKm).proyectado];
  }

  cambiarGlobo(redondo: boolean): void {
    this.globo.set(redondo);
    const activos = this.datos.activos();
    if (!redondo || !activos.length) { this.verTodo(); return; }
    const media = (eje: 0 | 1) => activos.reduce((suma, viaje) => suma + viaje.posicion.coord[eje], 0) / activos.length;
    this.lienzo.mapa?.flyTo({ center: [media(0), media(1)], zoom: 2.3, duration: 1200 });
  }

  verRuta(): void {
    const viaje = this.datos.buqueActivo();
    if (viaje) this.lienzo.encuadrar(viaje.ruta, { padding: this.margenLibre(), maxZoom: 7, duration: 900 });
  }

  /** Lo que tapan la barra, la línea de tiempo y la ventana lateral. */
  private margenLibre(): { top: number; bottom: number; left: number; right: number } {
    const lado = this.hayDetalle() && !this.estrecho ? 410 : 60;
    // En el teléfono la ventana sube desde abajo y tapa más de la mitad.
    const bajo = this.hayDetalle() && this.estrecho ? this.contenedorMapa().nativeElement.clientHeight * 0.62 : 150;
    return { top: 80, bottom: bajo, left: 60, right: lado };
  }

  // ---------- Herramientas (una a la vez) ----------

  cerrarHerramientas(): void {
    this.medicion.activa.set(false);
    this.medicion.limpiar();
    this.trazo.salir();
    this.datos.editando.set(false);
    this.plan.abierto.set(false);
    this.capasAbiertas.set(false);
  }

  alternar(herramienta: 'medir' | 'plan' | 'zona' | 'capas'): void {
    const abierta = { medir: this.medicion.activa(), plan: this.plan.abierto(), zona: this.datos.editando(), capas: this.capasAbiertas() }[herramienta];
    this.cerrarHerramientas();
    if (abierta) return;
    if (herramienta === 'capas') { this.capasAbiertas.set(true); return; }
    this.cerrarDetalle();
    if (herramienta === 'medir') this.medicion.activa.set(true);
    else if (herramienta === 'plan') this.plan.abrir();
    else {
      // Los contornos no se dibujan bien sobre la esfera: la edición usa el mapa plano.
      this.globo.set(false);
      this.datos.editando.set(true);
      this.trazo.elegir('circulo');
    }
    if (this.estrecho) this.panelAbierto.set(false);
  }

  alternarCapa(capa: CapaMapa): void {
    this.datos.capas.update(actual => ({ ...actual, [capa]: !actual[capa] }));
  }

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
    if (document.fullscreenElement || !this.enfoque()) return;
    this.enfoque.set(false);
    this.panelAbierto.set(this.panelAntesDeEnfoque);
  }

  /** La barra espaciadora reproduce o pausa, salvo que se esté escribiendo o sobre un botón. */
  @HostListener('document:keydown.space', ['$event'])
  alEspaciar(evento: Event): void {
    if ((evento.target as HTMLElement | null)?.closest('input, textarea, select, button, a, dialog, [role="dialog"]')) return;
    evento.preventDefault();
    this.tiempo.alternar();
  }

  /** La flota que se ve en la lista, con sus fechas y lo que hay que revisar. */
  async descargar(): Promise<void> {
    if (this.descargando()) return;
    this.descargando.set(true);
    try {
      await descargarFlota(this.panel.buques(), this.datos.ahora());
    } catch {
      this.avisos.avisar('No se pudo descargar', 'Vuelve a intentarlo.', 'alerta');
    } finally {
      this.descargando.set(false);
    }
  }

  /** Salta al momento en que llega un buque y lo elige. */
  verLlegada(id: string, momento: number): void {
    this.elegir({ tipo: 'buque', id }, { volar: false });
    this.tiempo.pausar();
    this.tiempo.ir(momento);
    const viaje = this.datos.viaje(id);
    if (viaje) this.lienzo.volar([...viaje.ruta].pop()!, 4.5, true);
  }

  /** Esc cierra una sola cosa por pulsación, de la más reciente a la más general. */
  @HostListener('document:keydown.escape', ['$event'])
  alEscapar(evento: Event): void {
    if ((evento.target as HTMLElement | null)?.closest('dialog, [role="dialog"]')) return;
    if (this.trazo.vertices().length) this.trazo.cancelar();
    else if (this.medicion.activa() || this.datos.editando() || this.plan.abierto() || this.capasAbiertas()) this.cerrarHerramientas();
    else if (this.datos.seleccion() || this.datos.borrador()) this.cerrarDetalle();
    else if (this.enfoque() && !document.fullscreenElement) void this.alternarEnfoque();
  }

  // ---------- Selección ----------

  elegir(seleccion: Seleccion, { volar = true } = {}): void {
    this.edicion.cancelar();
    this.globito?.remove();
    if (seleccion.tipo !== 'punto') this.cerrarHerramientas();
    this.datos.seleccion.set(seleccion);
    if (this.estrecho) this.panelAbierto.set(false);
    const viaje = this.datos.buqueActivo();
    const lugar = this.datos.puertoActivo() ?? this.datos.puntoActivo();
    const punto = this.datos.puntoActivo();
    if (punto && this.datos.puedeEditar(punto)) this.edicion.editar(punto);
    if (volar && viaje) this.lienzo.volar(this.tiempo.situacion(viaje).coord, 3.6, true);
    else if (volar && lugar) this.lienzo.volar([lugar.lng, lugar.lat], 5, true);
    this.recordarEnDireccion(viaje?.codigo ?? null);
  }

  cerrarDetalle(): void {
    this.edicion.cancelar();
    if (!this.datos.seleccion()) return;
    this.datos.seleccion.set(null);
    this.recordarEnDireccion(null);
  }

  private recordarEnDireccion(buque: string | null): void {
    void this.router.navigate([], { relativeTo: this.ruta, queryParams: { buque }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  /** Enter en el buscador abre el primer resultado. */
  abrirPrimero(): void {
    const id = { flota: this.panel.buques()[0]?.viaje.id, puertos: this.panel.puertos()[0]?.id, zonas: this.panel.zonas()[0]?.id, registro: undefined }[this.panel.pestana()];
    if (id) this.elegir({ tipo: ({ flota: 'buque', puertos: 'puerto', zonas: 'punto', registro: 'punto' } as const)[this.panel.pestana()], id });
  }

  abrirPestana(pestana: 'flota' | 'puertos' | 'zonas' | 'registro'): void {
    this.panel.pestana.set(pestana);
    if (pestana === 'registro') void this.registro.refrescar();
  }

  editarZonaDelPuerto(): void {
    const puerto = this.datos.puertoActivo();
    const zona = puerto && this.datos.zonaDePuerto().get(puerto.id);
    if (!zona) return;
    this.datos.editando.set(true);
    this.elegir({ tipo: 'punto', id: zona.id });
  }

  planificarDesde(id: string): void {
    this.cerrarHerramientas();
    this.cerrarDetalle();
    this.plan.abrir(id);
  }

  guardarZona(): Promise<void> {
    return this.edicion.guardar(() => {
      this.datos.editando.set(false);
      this.datos.seleccion.set(null);
      this.panel.pestana.set('zonas');
    });
  }

  async eliminarZona(): Promise<void> {
    const punto = this.datos.puntoActivo();
    if (!punto) return;
    const aceptado = await this.confirmacion().ask({
      title: `¿Eliminar «${punto.nombre}»?`, message: 'Gerencia y Administración dejarán de verla en el mapa y ya no avisará cuando entre o salga un buque.',
      accept: 'Eliminar zona', stay: 'Conservar', tone: 'danger',
    });
    if (!aceptado) return;
    await this.edicion.eliminar(punto);
    this.datos.editando.set(false);
  }

  irAEvento(evento: EventoGeo): void {
    if (this.estrecho) this.panelAbierto.set(false);
    this.registro.localizar(evento);
  }
}
