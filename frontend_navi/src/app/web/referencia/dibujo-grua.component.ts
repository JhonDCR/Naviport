import { Component, computed, input } from '@angular/core';
import { BanderaComponent, type Pais } from './bandera.component';
import { numero } from './equipos';

const ANCHO = 106;
const ALTO = 46;
const nervios = Array.from({ length: 19 }, (_, i) => `M${8 + i * 5} 6.500V${ALTO - 6.5}`).join('');
/** La aguja barre 240°: apunta abajo a la izquierda en cero y abajo a la derecha en el máximo. */
const BARRIDO = 240;
const polar = (grados: number, radio: number) => {
  const a = ((grados - 90) * Math.PI) / 180;
  return `${(Math.cos(a) * radio).toFixed(2)} ${(Math.sin(a) * radio).toFixed(2)}`;
};
const arco = (desde: number, hasta: number, radio: number) =>
  `M${polar(desde, radio)}A${radio} ${radio} 0 ${hasta - desde > 180 ? 1 : 0} 1 ${polar(hasta, radio)}`;

/**
 * Grúa de puerto que cuelga el contenedor de Ecuador de una balanza, sobre un buque con los de China y Estados
 * Unidos. La aguja y la etiqueta marcan el peso que calcula el visitante; el arco rojo es el final de lo permitido.
 * Va suelta sobre la página, como el globo de rutas: siluetas planas en grises y el color solo en la carga.
 */
@Component({
  selector: 'app-dibujo-grua',
  imports: [BanderaComponent],
  template: `
    <svg viewBox="8 2 508 300" role="img" [attr.aria-label]="'Grúa pesando un contenedor: ' + peso() + ' de un máximo de ' + maximo()">
      <!-- Muelle y mar -->
      <path class="suelo" d="M344 262H512V286q0 10-10 10H354q-10 0-10-10z" />
      <path class="mar" d="M10 279q9-6 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0" />
      <path class="mar suave" d="M46 291q9-6 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0" />

      <!-- Buque -->
      <g class="buque">
        <path class="rojo" d="M38 158H52V174H38z" />
        <path class="claro" d="M32 172H58V186H64V234H28V186H32z" />
        <path class="ventana" d="M34 192h24v5H34zM34 203h24v5H34zM34 214h24v5H34z" />
        <path class="casco" d="M16 232H332L320 262H28z" />
        <path class="rojo" d="M24.500 258H321.500L314 277H44Q30 275 24.500 258z" />
        <path class="ambar" d="M19 240H329L327.500 244H20.500z" />
        @for (caja of cubierta; track caja.pais) {
          <g [attr.transform]="'translate(' + caja.x + ' 186)'">
            <rect rx="2" [attr.class]="caja.color" [attr.width]="ancho" [attr.height]="alto" />
            <path class="nervio" [attr.d]="nervios" />
            <rect class="marco" x="27" y="5" width="52" height="36" rx="2" />
            <g transform="translate(29 7) scale(.8)" app-bandera [pais]="caja.pais" />
          </g>
        }
      </g>

      <!-- Camión que espera la carga -->
      <path class="tinta" d="M364 242h90v6h-90z" />
      <path class="ambar" d="M450 249V216q0-4 4-4h15q3 0 5 3l9 14q1 2 1 4v16z" />
      <path class="cristal" d="M457 218h10.500l8 12.500H457z" />
      <g class="rueda"><circle cx="378" cy="253" r="9" /><circle cx="399" cy="253" r="9" /><circle cx="467" cy="253" r="9" /></g>
      <g class="claro"><circle cx="378" cy="253" r="3.500" /><circle cx="399" cy="253" r="3.500" /><circle cx="467" cy="253" r="3.500" /></g>

      <!-- Grúa pórtico -->
      <path class="tirante" d="M424 31V9L140 31M424 9L502 31M361 134H487M359 176H489M364 136L486 174M484 136L362 174" />
      <path class="acero" d="M350 262L361 40h11L364 262zM498 262L487 40h-11L484 262z" />
      <path class="acero" d="M92 29H508V42H92z" />
      <path class="calado" [attr.d]="celosia" />
      <path class="acero" d="M377 42h34v22q0 4-4 4h-22q-3 0-4-3z" />
      <path class="ventana" d="M384 47h21v14h-17z" />

      <!-- Lo que cuelga: carro, balanza, separador y contenedor de Ecuador -->
      <path class="ambar" d="M203 42h42v7q0 3-3 3h-36q-3 0-3-3z" />
      <g class="cuelga">
        <path class="cable" d="M224 50V58M224 104V114M190 118L180 126M258 118L268 126" />
        <g transform="translate(224 81)">
          <circle class="esfera" r="25" />
          <path class="escala" [attr.d]="arcoBien" /><path class="escala alerta" [attr.d]="arcoAlerta" />
          <g class="aguja" [style.transform]="'rotate(' + giro() + 'deg)'"><path d="M-2.400 4L0-14 2.400 4z" /></g>
          <circle class="tinta" r="3.200" />
        </g>
        <path class="ambar" d="M180 112h88v6h-88z" />
        <g transform="translate(171 125)">
          <rect rx="2" class="verde" [attr.width]="ancho" [attr.height]="alto" />
          <path class="nervio" [attr.d]="nervios" />
          <rect class="marco" x="27" y="5" width="52" height="36" rx="2" />
          <g transform="translate(29 7) scale(.8)" app-bandera pais="ecuador" />
        </g>
      </g>
      <g class="etiqueta" [class.es-alerta]="uso() > 0.9">
        <path d="M250 81H266" />
        <rect x="264" y="63" width="84" height="36" rx="18" />
        <text x="306" y="88">{{ peso() }}</text>
      </g>
    </svg>
    <p><strong>{{ peso() }} {{ unidades() > 1 ? 'en cada contenedor' : 'en tu contenedor' }}</strong> El máximo es {{ maximo() }}.</p>
  `,
  styles: `
    :host {
      display: block;
      --tinta: #111418; --acero: #2b3b51; --calado: #fff; --claro: #dfe5ea; --casco: #1c2a3e; --suelo: #cbd3da; --ola: #8b98a4;
      --ambar: #ffb000; --rojo: #dd3a26; --verde: #0c8f68; --azul: #2f4fa8; --cristal: #fff; --pastilla: #fff;
    }
    :host-context(.navi-dark) {
      --tinta: #f3f7fb; --acero: #d5dce2; --calado: #121314; --claro: #f3f7fb; --casco: #4a5663; --suelo: #3d444c; --ola: #7d8893;
      --ambar: #ffb703; --rojo: #f0452f; --verde: #12a87b; --azul: #3f66d6; --cristal: #121314; --pastilla: #1d2125;
    }
    svg { display: block; width: 100%; height: auto; overflow: visible; font-family: inherit; }
    .tinta, .aguja { fill: var(--tinta); }
    .acero { fill: var(--acero); }
    .claro { fill: var(--claro); }
    .casco { fill: var(--casco); }
    .suelo { fill: var(--suelo); }
    .ambar { fill: var(--ambar); }
    .rojo { fill: var(--rojo); }
    .verde { fill: var(--verde); }
    .azul { fill: var(--azul); }
    .ventana { fill: #ffb703; }
    .cristal { fill: var(--cristal); }
    .rueda { fill: #111418; stroke: var(--claro); stroke-width: 2; }
    .marco { fill: #fff; }
    .nervio { fill: none; stroke: #000; stroke-width: 1.4; opacity: .22; }
    .mar, .cable, .tirante, .calado { fill: none; stroke-linecap: round; stroke-linejoin: round; }
    .mar { stroke: var(--ola); stroke-width: 2.4; }
    .suave { opacity: .5; }
    .tirante { stroke: var(--acero); stroke-width: 3; }
    .calado { stroke: var(--calado); stroke-width: 1.6; }
    .cable { stroke: var(--tinta); stroke-width: 2.4; }
    .esfera { fill: var(--pastilla); stroke: var(--tinta); stroke-width: 3; }
    .escala { fill: none; stroke: var(--ambar); stroke-width: 5; }
    .escala.alerta { stroke: var(--rojo); }
    .aguja { transition: transform 600ms cubic-bezier(.3, 1.3, .5, 1); }
    .etiqueta path { fill: none; stroke: var(--ambar); stroke-width: 3; }
    .etiqueta rect { fill: var(--ambar); }
    .etiqueta text { fill: #111418; font-size: 19px; font-weight: 700; text-anchor: middle; font-variant-numeric: tabular-nums; }
    .es-alerta path { stroke: var(--rojo); }
    .es-alerta rect { fill: var(--rojo); }
    .es-alerta text { fill: #fff; }
    p { margin: 14px 0 0; color: var(--navi-text-secundario); font-size: var(--web-small); text-align: center; }
    p strong { color: var(--navi-text-principal); }
    p strong::after { content: '.'; }
    .cuelga { transform-origin: 224px 45px; animation: mecer 5s ease-in-out infinite alternate; }
    .buque { animation: flotar 4s ease-in-out infinite alternate; }
    @keyframes mecer { from { transform: rotate(-1.4deg); } to { transform: rotate(1.4deg); } }
    @keyframes flotar { from { transform: translateY(-1px); } to { transform: translateY(2px); } }
    @media (prefers-reduced-motion: reduce) { .cuelga, .buque { animation: none; } .aguja { transition: none; } }
  `,
})
export class DibujoGruaComponent {
  /** Kilos del pedido completo, en cuántos contenedores se reparte y cuánto admite cada uno. */
  readonly kilos = input(0);
  readonly unidades = input(1);
  readonly admite = input.required<number>();

  readonly uso = computed(() => this.kilos() / this.unidades() / this.admite());
  readonly giro = computed(() => Math.min(1, this.uso()) * BARRIDO - BARRIDO / 2);
  readonly peso = computed(() => `${numero(this.kilos() / this.unidades() / 1000)} t`);
  readonly maximo = computed(() => `${numero(this.admite() / 1000)} t`);

  protected readonly ancho = ANCHO;
  protected readonly alto = ALTO;
  protected readonly nervios = nervios;
  protected readonly arcoBien = arco(-BARRIDO / 2, BARRIDO * 0.4, 18.5);
  protected readonly arcoAlerta = arco(BARRIDO * 0.4, BARRIDO / 2, 18.5);
  protected readonly celosia = 'M97 39' + 'l9-7 9 7'.repeat(22);
  protected readonly cubierta: readonly { pais: Pais; x: number; color: string }[] = [
    { pais: 'china', x: 76, color: 'ambar' },
    { pais: 'eeuu', x: 192, color: 'azul' },
  ];
}
