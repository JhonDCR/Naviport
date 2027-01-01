import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { pause, play } from 'ionicons/icons';
import { type Coordenada, largoKm, rutaDeReferencia } from '../../shared/geo/rutas-maritimas';
import { BanderaComponent } from './bandera.component';
import { numero } from './equipos';
import { type Camara, camaraPara, crearEscena, dibujarGlobo } from './globo-ruta';

const KM_POR_MILLA = 1.852;
const DIA = 86_400_000;
/** Lo que dura el viaje animado de puerto a puerto y la pausa al llegar, en milisegundos. */
const VIAJE = 14_000;
const PAUSA = 2_500;

interface Origen { id: 'china' | 'eeuu'; ciudad: string; pais: string; zoom: number; texto: string; paso?: { nombre: string; punto: Coordenada } }

const origenes: readonly Origen[] = [
  { id: 'china', ciudad: 'Shanghái', pais: 'China', zoom: 1, texto: 'Cruza el Pacífico de lado a lado, sin canales.' },
  { id: 'eeuu', ciudad: 'Miami', pais: 'Estados Unidos', zoom: 2.1, texto: 'Baja por el Caribe y cruza el Canal de Panamá.',
    paso: { nombre: 'Canal de Panamá', punto: [-79.7, 9.1] } },
];

/** Fecha local en el formato de `<input type="date">`. */
const paraCampo = (fecha: Date): string =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;

/**
 * Globo con el viaje del buque y cálculo de la llegada: distancia de la ruta de referencia (la misma del
 * geovisor), velocidad elegida y fecha de salida. Solo cuenta navegación; las esperas se explican en la página.
 * El globo gira con el buque, se puede arrastrar y se detiene fuera de la pantalla o con movimiento reducido.
 */
@Component({
  selector: 'app-calculadora-llegada',
  imports: [BanderaComponent, IonIcon],
  templateUrl: './calculadora-llegada.component.html',
  styleUrl: './calculadora-llegada.component.scss',
})
export class CalculadoraLlegadaComponent {
  readonly numero = numero;
  readonly icons = { pause, play };
  readonly origenes = origenes;
  readonly origen = signal(origenes[0]);
  readonly nudos = signal(16);
  readonly hoy = paraCampo(new Date());
  readonly salida = signal(paraCampo(new Date(Date.now() + 7 * DIA)));
  readonly enMarcha = signal(true);
  /** Día del viaje que muestra el globo. */
  readonly dia = signal(0);

  private readonly ruta = computed(() => rutaDeReferencia(this.origen().ciudad, 'Guayaquil')?.puntos ?? []);
  private readonly escena = computed(() => {
    const { id, ciudad, zoom, paso } = this.origen();
    return crearEscena(this.ruta(), { paises: [id, 'ecuador'], ciudad, destino: 'Guayaquil', zoom, paso });
  });
  readonly km = computed(() => largoKm(this.ruta()));
  readonly dias = computed(() => Math.ceil(this.km() / KM_POR_MILLA / (this.nudos() * 24)));
  readonly llegada = computed(() => this.fecha(this.dias(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
  readonly momento = computed(() => {
    const [dia, dias] = [this.dia(), this.dias()];
    const nombre = dia === 0 ? `Sale de ${this.origen().ciudad}` : dia >= dias ? 'Llega a Guayaquil' : `Día ${dia} de ${dias}`;
    return { nombre, fecha: this.fecha(dia, { day: 'numeric', month: 'long' }) };
  });

  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private readonly barra = viewChild.required<ElementRef<HTMLInputElement>>('barra');
  private avance = 0;
  private espera = 0;
  private camara: Camara | null = null;
  private giro = { lng: 0, lat: 0 };
  private arrastre: { x: number; y: number } | null = null;
  private anterior = 0;
  private cuadro = 0;
  private visible = false;
  private readonly quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    if (this.quieto) this.enMarcha.set(false);
    // Otro origen es otro viaje: empieza en su puerto y olvida el giro hecho a mano.
    effect(() => {
      this.escena();
      this.giro = { lng: 0, lat: 0 };
      this.espera = 0;
      this.avance = this.quieto ? 0.5 : 0;
    });
    effect(() => {
      this.escena();
      this.enMarcha();
      this.contarDia(this.dias());
      this.pedir();
    });
    const destruir = inject(DestroyRef);
    afterNextRender(() => {
      const lienzo = this.lienzo().nativeElement;
      const tamano = new ResizeObserver(() => {
        const densidad = Math.min(2, devicePixelRatio || 1);
        lienzo.width = lienzo.height = Math.round(lienzo.clientWidth * densidad);
        this.pedir();
      });
      const vista = new IntersectionObserver(([entrada]) => {
        this.visible = entrada.isIntersecting;
        this.pedir();
      });
      const tema = new MutationObserver(() => this.pedir());
      tamano.observe(lienzo);
      vista.observe(lienzo);
      tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      destruir.onDestroy(() => {
        cancelAnimationFrame(this.cuadro);
        [tamano, vista, tema].forEach((observador) => observador.disconnect());
      });
    });
  }

  alternar(): void {
    if (this.avance >= 1) this.avance = 0;
    this.enMarcha.update((activo) => !activo);
  }

  /** Mover la barra a mano detiene el viaje en ese punto. */
  llevar(valor: number): void {
    this.enMarcha.set(false);
    this.avance = valor;
    this.contarDia(this.dias());
    this.pedir();
  }

  agarrar(evento: PointerEvent): void {
    this.arrastre = { x: evento.clientX, y: evento.clientY };
    this.lienzo().nativeElement.setPointerCapture(evento.pointerId);
  }

  girar(evento: PointerEvent): void {
    if (!this.arrastre) return;
    const grados = 130 / this.lienzo().nativeElement.clientWidth / this.escena().zoom;
    this.giro.lng -= (evento.clientX - this.arrastre.x) * grados;
    // En táctil el gesto vertical desplaza la página: solo gira a los lados.
    if (evento.pointerType === 'mouse') this.giro.lat = Math.max(-60, Math.min(60, this.giro.lat + (evento.clientY - this.arrastre.y) * grados));
    this.arrastre = { x: evento.clientX, y: evento.clientY };
    this.camara = null;
    this.pedir();
  }

  soltar(): void {
    this.arrastre = null;
    this.pedir();
  }

  private fecha(dias: number, formato: Intl.DateTimeFormatOptions): string | null {
    const [, anio, mes, dia] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(this.salida())?.map(Number) ?? [];
    return anio ? new Intl.DateTimeFormat('es-EC', formato).format(new Date(anio, mes - 1, dia + dias)) : null;
  }

  private contarDia(dias: number): void {
    this.dia.set(this.avance >= 1 ? dias : Math.floor(this.avance * dias));
  }

  private pedir(): void {
    cancelAnimationFrame(this.cuadro);
    this.cuadro = requestAnimationFrame((ahora) => this.pintar(ahora));
  }

  private pintar(ahora: number): void {
    const lienzo = this.lienzo().nativeElement;
    const ctx = lienzo.getContext('2d');
    if (!ctx || !lienzo.width) return;
    const paso = this.anterior ? Math.min(50, ahora - this.anterior) : 16;
    this.anterior = ahora;
    const viajando = this.enMarcha() && this.visible && !this.arrastre;
    if (viajando) this.avanzar(paso);
    this.barra().nativeElement.value = String(this.avance);

    const base = camaraPara(this.escena(), this.avance);
    const meta: Camara = { lng: base.lng + this.giro.lng, lat: Math.max(-80, Math.min(80, base.lat + this.giro.lat)), zoom: base.zoom };
    let falta = 0;
    if (!this.camara || this.quieto) {
      this.camara = meta;
    } else {
      const suave = 1 - Math.exp(-paso / 260);
      const dLng = ((((meta.lng - this.camara.lng + 180) % 360) + 360) % 360) - 180;
      falta = Math.abs(dLng) + Math.abs(meta.zoom - this.camara.zoom) * 20;
      this.camara = {
        lng: this.camara.lng + dLng * suave,
        lat: this.camara.lat + (meta.lat - this.camara.lat) * suave,
        zoom: this.camara.zoom + (meta.zoom - this.camara.zoom) * suave,
      };
    }
    const lado = lienzo.clientWidth;
    ctx.setTransform(lienzo.width / lado, 0, 0, lienzo.width / lado, 0, 0);
    dibujarGlobo(ctx, lado, this.escena(), this.camara, this.avance, document.documentElement.classList.contains('navi-dark'));
    if (viajando || falta > 0.05) this.pedir(); else this.anterior = 0;
  }

  /** Suma tiempo al viaje; al llegar espera un momento y vuelve a zarpar. */
  private avanzar(paso: number): void {
    if (this.avance < 1) {
      this.avance = Math.min(1, this.avance + paso / VIAJE);
    } else if ((this.espera += paso) > PAUSA) {
      this.espera = 0;
      this.avance = 0;
    }
    this.contarDia(this.dias());
  }
}
