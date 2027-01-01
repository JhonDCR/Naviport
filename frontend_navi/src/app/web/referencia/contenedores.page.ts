import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { arrowDown, openOutline } from 'ionicons/icons';
import { Equipment, equipment, equipmentSource, Family, numero } from './equipos';
import { ContenedorPlanoComponent, meters } from './contenedor-plano.component';
import { CalculadoraEncajeComponent } from './calculadora-encaje.component';
import { irA } from './ir-a';
import { PreguntasComponent, type Pregunta } from './preguntas.component';
import { SiguienteComponent } from './siguiente.component';
import { WebFrameComponent } from './web-frame.component';

const filters: readonly { id: Family | 'Todos'; label: string }[] = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Seco', label: 'Secos' },
  { id: 'Refrigerado', label: 'Refrigerados' },
  { id: 'Especial', label: 'Especiales' },
];

const preguntas: readonly Pregunta[] = [
  { title: '¿Conviene uno de 40 pies o dos de 20?', text: 'Si tu carga ocupa mucho y pesa poco, uno de 40. Si pesa mucho, dos de 20: cada uno admite casi el mismo peso que uno de 40, así que entre los dos cargas cerca del doble.' },
  { title: '¿Qué significa «High Cube»?', text: 'Es un contenedor unos 30 cm más alto por dentro. Sirve cuando apilas cajas o cuando tu pieza no pasa por una puerta normal.' },
  { title: '¿Un contenedor refrigerado sirve para congelar?', text: 'No está hecho para enfriar carga caliente, sino para mantenerla. La mercancía debe entrar ya a la temperatura del viaje.' },
  { title: '¿Las medidas son iguales en todas las navieras?', text: 'Casi. Las de fuera son estándar, pero por dentro cambian unos milímetros según el fabricante. Si tu pieza entra muy justa, pide la ficha exacta de tu equipo.' },
];

@Component({
  selector: 'app-contenedores',
  templateUrl: './contenedores.page.html',
  styleUrl: './contenedores.page.scss',
  imports: [CalculadoraEncajeComponent, ContenedorPlanoComponent, IonIcon, PreguntasComponent, SiguienteComponent, WebFrameComponent],
})
export class ContenedoresPage {
  readonly provider = equipmentSource;
  readonly icons = { arrowDown, openOutline };
  readonly filters = filters;
  readonly total = equipment.length;
  /** Lámina de la cabecera: el más corto y el más alto del catálogo, a la misma escala. */
  readonly lineup = [equipment[0], equipment[2]];
  /** Equipo de la lámina «Cómo leer las medidas». */
  readonly reference = equipment[0];
  readonly family = signal<Family | 'Todos'>('Todos');
  readonly equipos = equipment;
  readonly irA = irA;
  readonly numero = numero;
  readonly preguntas = preguntas;
  /** Siempre hay dos: empieza con la duda más común, el de 40 normal o el alto. */
  readonly selected = signal<readonly Equipment[]>([equipment[1], equipment[2]]);
  /** La diferencia en una frase, para no tener que restar. */
  readonly veredicto = computed(() => {
    const [a, b] = this.selected();
    if (!a.volume || !b.volume) return 'El Flat Rack no tiene paredes ni techo: se elige por la forma de la pieza, no por el volumen.';
    const [grande, chico] = a.volume >= b.volume ? [a, b] : [b, a];
    const extra = Math.round(((grande.volume ?? 0) - (chico.volume ?? 0)) * 10) / 10;
    const alto = Math.round((((grande.door?.[1] ?? 0) - (chico.door?.[1] ?? 0)) / 10));
    if (!extra) return `Tienen el mismo volumen. ${alto ? `La diferencia está en la puerta: ${Math.abs(alto)} cm de alto.` : ''}`;
    const puerta = alto > 0 ? ` y su puerta es ${alto} cm más alta` : '';
    return `${grande.title} ofrece ${numero(extra)} m³ más${puerta}.`;
  });
  readonly visible = computed(() => equipment.filter((item) =>
    this.family() === 'Todos' || item.family === this.family(),
  ));

  /** Medidas en metros para las tarjetas: [2340, 2292] → «2,34 × 2,29 m». */
  inMeters(values: readonly (number | undefined)[]): string {
    return values.filter((value): value is number => value !== undefined).map((value) => meters(value).slice(0, -2)).join(' × ') + ' m';
  }

  /** Pone el equipo en la comparación (sale el más antiguo) y baja hasta ella. */
  comparar(item: Equipment): void {
    const [, segundo] = this.selected();
    if (!this.selected().includes(item)) this.selected.set([segundo, item]);
    irA('comparacion');
  }

  cambiar(posicion: number, id: string): void {
    const item = equipment.find((equipo) => equipo.id === id);
    if (item) this.selected.update((picks) => picks.map((actual, i) => (i === posicion ? item : actual)));
  }
}
