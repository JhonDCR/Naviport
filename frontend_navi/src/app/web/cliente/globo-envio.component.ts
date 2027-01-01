import { Component, DestroyRef, ElementRef, afterNextRender, computed, effect, inject, input, viewChild } from '@angular/core';
import { rutaPorMar, type PuertoEnMapa } from '../../shared/geo/red-maritima';
import { normalizar } from '../../shared/geo/rutas-maritimas';
import { crearEscena, camaraPara, dibujarGlobo, type Camara, type PaisDelMapa, type TonoRuta } from '../referencia/globo-ruta';

const entradaMs = 1_800;
const RAD = Math.PI / 180;
/** País por el dato del envío («… - CHN)», «México») o, si no lo trae, por la ciudad. */
const paises: readonly [RegExp, PaisDelMapa][] = [
  [/chn|china|shanghai/, 'china'], [/usa|estados unidos|miami/, 'eeuu'], [/ecu|guayaquil/, 'ecuador'], [/mex|manzanillo/, 'mexico'],
  [/per\b|peru|callao/, 'peru'], [/col\b|colombia|cartagena/, 'colombia'], [/pan\b|panama|balboa/, 'panama'], [/cri\b|costa rica|limon/, 'costarica'],
];
const canal: readonly [number, number] = [-79.7, 9.1];

export interface PuertoEnvio extends PuertoEnMapa { detalle: string }

const paisDe = ({ detalle }: PuertoEnvio): PaisDelMapa[] => {
  const texto = normalizar(detalle);
  return paises.filter(([reconoce]) => reconoce.test(texto)).slice(0, 1).map(([, pais]) => pais);
};

/** `true` si se sabe dónde están los dos puertos. */
export function hayGlobo(origen: PuertoEnvio, destino: PuertoEnvio): boolean {
  return rutaPorMar(origen, destino) !== null;
}

/** Globo del viaje: lo recorrido, lo que falta y el buque en su avance estimado por fechas. Se gira arrastrando. */
@Component({
  selector: 'app-globo-envio',
  template: `<canvas #lienzo role="img" [attr.aria-label]="'Globo con la ruta de ' + origen().ciudad + ' a ' + destino().ciudad"
    (pointerdown)="agarrar($event)" (pointermove)="girar($event)" (pointerup)="arrastre = null" (pointercancel)="arrastre = null"></canvas>`,
  styles: `
    :host { display: block; }
    canvas { display: block; width: 100%; aspect-ratio: 1; cursor: grab; touch-action: pan-y; }
    canvas:active { cursor: grabbing; }
  `,
})
export class GloboEnvioComponent {
  readonly origen = input.required<PuertoEnvio>();
  readonly destino = input.required<PuertoEnvio>();
  readonly tono = input<TonoRuta>('azul');
  readonly avance = input(0);
  arrastre: { x: number; y: number } | null = null;
  private readonly lienzo = viewChild.required<ElementRef<HTMLCanvasElement>>('lienzo');
  private readonly escena = computed(() => {
    const [origen, destino] = [this.origen(), this.destino()];
    const ruta = rutaPorMar(origen, destino) ?? [];
    const lejosDelCanal = [ruta[0], ruta[ruta.length - 1]].every(([lng, lat]) => Math.hypot(lng - canal[0], lat - canal[1]) > 5);
    const pasaPorPanama = ruta.some(([lng, lat]) => Math.hypot(lng - canal[0], lat - canal[1]) < 1);
    const escena = crearEscena(ruta, {
      paises: [...paisDe(origen), ...paisDe(destino)], ciudad: origen.ciudad, destino: destino.ciudad, tono: this.tono(), zoom: 1,
      paso: pasaPorPanama && lejosDelCanal ? { nombre: 'Canal de Panamá', punto: [...canal] } : undefined,
    });
    // Una ruta corta se acerca hasta ocupar buena parte del disco y se ve entera, con sus dos puertos.
    const [x, y, z] = [0, 1, 2].map(eje => escena.curva.reduce((suma, punto) => suma + punto[eje], 0));
    const largo = Math.hypot(x, y, z) || 1;
    const centro = [x / largo, y / largo, z / largo];
    const lejos = Math.max(...escena.curva.map(punto => Math.hypot(...punto.map((valor, eje) => valor - centro[eje]))));
    const zoom = Math.min(6, Math.max(1, 0.68 / lejos));
    return { ...escena, zoom, fija: zoom > 1.2 ? { lng: Math.atan2(centro[1], centro[0]) / RAD, lat: Math.asin(centro[2]) / RAD, zoom } : null };
  });
  private giro = { lng: 0, lat: 0 };
  private inicio = 0;
  private cuadro = 0;
  private readonly quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    const destruir = inject(DestroyRef);
    effect(() => { this.escena(); this.avance(); this.inicio = 0; this.pedir(); });
    afterNextRender(() => {
      const lienzo = this.lienzo().nativeElement;
      const tamano = new ResizeObserver(() => {
        lienzo.width = lienzo.height = Math.round(lienzo.clientWidth * Math.min(2, devicePixelRatio || 1));
        this.pedir();
      });
      const tema = new MutationObserver(() => this.pedir());
      tamano.observe(lienzo);
      tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      destruir.onDestroy(() => { cancelAnimationFrame(this.cuadro); tamano.disconnect(); tema.disconnect(); });
    });
  }

  agarrar(evento: PointerEvent): void {
    this.arrastre = { x: evento.clientX, y: evento.clientY };
    this.lienzo().nativeElement.setPointerCapture(evento.pointerId);
  }

  girar(evento: PointerEvent): void {
    if (!this.arrastre) return;
    const grados = 130 / this.lienzo().nativeElement.clientWidth / this.escena().zoom;
    this.giro.lng -= (evento.clientX - this.arrastre.x) * grados;
    if (evento.pointerType === 'mouse') this.giro.lat = Math.max(-60, Math.min(60, this.giro.lat + (evento.clientY - this.arrastre.y) * grados));
    this.arrastre = { x: evento.clientX, y: evento.clientY };
    this.pedir();
  }

  private pedir(): void {
    cancelAnimationFrame(this.cuadro);
    this.cuadro = requestAnimationFrame(ahora => this.pintar(ahora));
  }

  /** Al entrar, el buque avanza desde el puerto hasta donde va hoy. */
  private pintar(ahora: number): void {
    const lienzo = this.lienzo().nativeElement;
    const ctx = lienzo.getContext('2d');
    if (!ctx || !lienzo.width) return;
    this.inicio ||= ahora;
    const t = this.quieto ? 1 : Math.min(1, (ahora - this.inicio) / entradaMs);
    const p = this.avance() * (1 - (1 - t) ** 3);
    const base = this.escena().fija ?? camaraPara(this.escena(), p);
    const camara: Camara = { ...base, lng: base.lng + this.giro.lng, lat: Math.max(-80, Math.min(80, base.lat + this.giro.lat)) };
    const lado = lienzo.clientWidth;
    ctx.setTransform(lienzo.width / lado, 0, 0, lienzo.width / lado, 0, 0);
    dibujarGlobo(ctx, lado, this.escena(), camara, p, document.documentElement.classList.contains('navi-dark'));
    if (t < 1) this.pedir();
  }
}
