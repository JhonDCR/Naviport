import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { checkmarkOutline, copyOutline, openOutline } from 'ionicons/icons';
import { copyText } from '../../shared/ui/copy-text';
import { DibujoGruaComponent } from '../dibujo-grua.component';
import { equipment, espacioPara, numero, type Pedido } from '../equipos';

/** Cuerpo de la guía para preparar la carga: cuánto espacio ocupa el pedido, qué datos reunir, los papeles de aduana y los pasos. */
@Component({
  selector: 'app-guia-preparar',
  imports: [DibujoGruaComponent, IonIcon],
  templateUrl: './guia-preparar.component.html',
  styleUrl: './guia-preparar.component.scss',
})
export class GuiaPrepararComponent {
  readonly icons = { checkmarkOutline, copyOutline, openOutline };

  readonly pedido = signal<Pedido>({ largo: 120, ancho: 80, alto: 100, piezas: 40, kilos: 250 });
  readonly campos: readonly { id: keyof Pedido; nombre: string; unidad: string; max: number }[] = [
    { id: 'largo', nombre: 'Largo', unidad: 'cm', max: 2000 },
    { id: 'ancho', nombre: 'Ancho', unidad: 'cm', max: 2000 },
    { id: 'alto', nombre: 'Alto', unidad: 'cm', max: 2000 },
    { id: 'piezas', nombre: 'Cantidad', unidad: 'uds.', max: 100000 },
    { id: 'kilos', nombre: 'Peso de cada una', unidad: 'kg', max: 50000 },
  ];
  readonly espacio = computed(() => {
    const pedido = this.pedido();
    return Object.values(pedido).every((valor) => valor > 0) ? espacioPara(pedido) : null;
  });
  /** La opción con menos equipos y, a igual cantidad, la que viaja más llena. */
  readonly mejor = computed(() => this.espacio()?.opciones.reduce<ReturnType<typeof espacioPara>['opciones'][number] | null>(
    (mejor, opcion) => !mejor || opcion.unidades < mejor.unidades || (opcion.unidades === mejor.unidades && opcion.usoVolumen > mejor.usoVolumen) ? opcion : mejor, null) ?? null);

  readonly checklist = [
    { group: 'Medidas y peso', items: ['Largo, ancho y alto del bulto mayor, con el palé', 'Número de piezas', 'Peso total y peso del bulto mayor'] },
    { group: 'Manipulación', items: ['Por dónde debe entrar la mercancía', 'Si necesita montacargas o grúa', 'Si se puede apilar o girar'] },
    { group: 'Condiciones', items: ['Temperatura, si la carga es refrigerada', 'Mercancía peligrosa o frágil', 'Puerto de origen y fecha deseada'] },
  ];
  readonly checked = signal<ReadonlySet<string>>(new Set());
  readonly total = this.checklist.reduce((sum, group) => sum + group.items.length, 0);
  readonly copiado = signal(false);

  /** Requisitos publicados por la SENAE para importar a consumo; «quién lo da» orienta a quien importa por primera vez. */
  readonly documentos = [
    { nombre: 'Factura comercial', quien: 'Tu proveedor', para: 'Demuestra qué compraste y cuánto costó. Sobre ese valor se calculan los tributos.' },
    { nombre: 'Documento de transporte', quien: 'La naviera o su agente', para: 'Prueba que la carga viaja a tu nombre. Sin él no se puede retirar.' },
    { nombre: 'Declaración aduanera de importación', quien: 'Tú o tu agente de aduana', para: 'Se envía por Ecuapass y abre el trámite de ingreso.' },
    { nombre: 'Permisos previos', quien: 'La autoridad de cada producto', para: 'Solo si tu mercancía los exige, según su clasificación arancelaria. Pregunta antes de comprar.' },
    { nombre: 'Certificado de origen', quien: 'Tu proveedor', para: 'Opcional. Puede reducir tributos cuando existe un acuerdo con el país de origen.' },
  ];
  readonly pasos = [
    { titulo: 'Mide y pesa con el embalaje puesto', texto: 'Las medidas del producto no sirven: el palé y la caja suman. Un dato mal tomado cambia el contenedor y el precio.' },
    { titulo: 'Regístrate en Ecuapass', texto: 'Quien importa debe constar como operador de comercio exterior. Hazlo antes de que zarpe el buque.' },
    { titulo: 'Pide el precio con la lista completa', texto: 'Con los nueve datos recibes un valor cerrado en lugar de una aproximación.' },
    { titulo: 'Envía la factura y revisa el documento de transporte', texto: 'Tu nombre, el RUC y el código del contenedor deben coincidir en los dos. Corregirlo después cuesta tiempo.' },
    { titulo: 'Declara, paga y retira', texto: 'La aduana calcula los tributos, puede revisar la carga y autoriza la salida del puerto.' },
  ];

  set(campo: keyof Pedido, valor: string, max: number): void {
    const numero = Math.max(0, Math.min(max, Math.round(Number(valor) || 0)));
    this.pedido.update((pedido) => ({ ...pedido, [campo]: numero }));
  }

  readonly numero = numero;
  /** Sin un equipo recomendado, la balanza usa el límite del de 20 pies. */
  readonly limite = computed(() => this.mejor()?.item.payload ?? equipment[0].payload);
  readonly tope = (parte: number): number => Math.min(1, parte);
  readonly porciento = (parte: number): string => `${Math.max(1, Math.round(this.tope(parte) * 100))} %`;

  toggle(item: string): void {
    const next = new Set(this.checked());
    if (next.has(item)) next.delete(item); else next.add(item);
    this.checked.set(next);
  }

  /** Lista en texto para pegarla en un correo o un chat con el proveedor. */
  async copiar(): Promise<void> {
    const texto = this.checklist
      .map(({ group, items }) => `${group}\n${items.map((item) => `- ${item}: `).join('\n')}`)
      .join('\n\n');
    this.copiado.set(await copyText(`Datos para cotizar el embarque\n\n${texto}`));
    setTimeout(() => this.copiado.set(false), 2500);
  }
}
