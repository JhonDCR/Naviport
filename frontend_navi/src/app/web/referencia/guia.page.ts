import { Component, computed, input } from '@angular/core';
import { Params, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { arrowForward, chevronDown } from 'ionicons/icons';
import { GuiaFlotaComponent } from './guias/guia-flota.component';
import { GuiaPrepararComponent } from './guias/guia-preparar.component';
import { GuiaRutasComponent } from './guias/guia-rutas.component';
import { GuiaSeguimientoComponent } from './guias/guia-seguimiento.component';
import { ContenedorPlanoComponent } from './contenedor-plano.component';
import { equipment } from './equipos';
import { WebFrameComponent } from './web-frame.component';

interface GuideEntry {
  group: string;
  title: string;
  intro: string;
  photo: { src: string; alt: string; credit: string; url: string };
  /** En las guías de contenedores, la cabecera muestra el plano de la puerta en lugar de la foto. */
  plate?: boolean;
  /** Dato clave que acompaña a la foto (o al plano) de la cabecera. */
  highlight: { label: string; text: string };
  questions: { title: string; text: string }[];
  action: { label: string; path: string; query?: Params };
  next: { label: string; path: string };
}

type GuideSection = 'rutas-maritimas' | 'seguimiento-maritimo' | 'preparar-embarque' | 'operacion-de-flota';

const guides: Record<GuideSection, GuideEntry> = {
  'rutas-maritimas': {
    group: 'Servicios',
    title: 'Rutas marítimas hacia Guayaquil',
    intro: 'Dos orígenes de referencia, un puerto de llegada. Qué tramo recorre tu carga y qué revisar en cada uno.',
    photo: { src: 'assets/web/terminal-nocturna-vancouver.webp', alt: 'Terminal de contenedores iluminada de noche con un buque atracado bajo las grúas',
      credit: 'Albert Stoynov', url: 'https://unsplash.com/photos/oL3wEM0JEwQ' },
    highlight: { label: 'Puerto de llegada', text: 'Guayaquil, Ecuador · ECGYE' },
    questions: [
      { title: '¿Estas rutas tienen un horario fijo?', text: 'Son referencias del proyecto. Para conocer una fecha de llegada, abre la ficha del embarque asociado a tu cuenta.' },
      { title: '¿Puedo encontrar el envío si solo conozco el puerto?', text: 'Sí. En Mis envíos puedes buscar por puerto de origen o destino y combinar la búsqueda con el filtro de estado.' },
    ],
    action: { label: 'Ver mis envíos', path: '/portal-cliente/envios' },
    next: { label: 'Aprende a leer el seguimiento', path: '/seguimiento-maritimo' },
  },
  'seguimiento-maritimo': {
    group: 'Servicios',
    title: 'Seguimiento de embarques',
    intro: 'Cómo encontrar tu contenedor, leer su ficha y saber qué significa cada estado del viaje.',
    photo: { src: 'assets/web/buque-portacontenedores.webp', alt: 'Vista aérea de un buque cargado de contenedores en mar abierto',
      credit: 'Bent Van Aeken', url: 'https://unsplash.com/photos/an-aerial-view-of-a-cargo-ship-in-the-ocean-0A7YwYhZhWw' },
    highlight: { label: 'Dónde consultarlo', text: 'Tu cuenta · Envíos' },
    questions: [
      { title: '¿Qué significa un evento pendiente?', text: 'Busca la etiqueta de cada movimiento en el historial. Si aparece Pendiente, el evento aún no figura como completado.' },
      { title: '¿Por qué no aparece mi contenedor?', text: 'Revisa el código, limpia los filtros y comprueba que hayas iniciado sesión con la cuenta asociada a ese embarque.' },
      { title: '¿Qué tan exacta es la llegada estimada?', text: 'Se calcula con el último movimiento registrado del viaje y puede cambiar si el buque se retrasa; la ficha muestra siempre la más reciente.' },
    ],
    action: { label: 'Abrir mis envíos', path: '/portal-cliente/envios' },
    next: { label: 'Consultar las rutas del proyecto', path: '/rutas-maritimas' },
  },
  'preparar-embarque': {
    group: 'Contenedores',
    title: 'Cómo preparar la carga',
    intro: 'Mide tu bulto más grande y comprueba en qué contenedores entra por la puerta antes de reservar.',
    photo: { src: 'assets/web/patio-contenedores-frankfurt.webp', alt: 'Contenedores apilados en un patio de carga junto a un camión con remolque',
      credit: 'Bernd Dittrich', url: 'https://unsplash.com/photos/Xk1IfNnEhRA' },
    plate: true,
    highlight: { label: 'Empieza por la puerta', text: 'Suele ser más pequeña que el interior.' },
    questions: [
      { title: '¿Qué pasa si el bulto cabe dentro pero no pasa por la puerta?', text: 'Consulta cómo se cargará la pieza antes de confirmar el equipo. El catálogo incluye opciones con acceso superior o abierto.' },
      { title: '¿La calculadora tiene en cuenta el peso?', text: 'No. Solo compara medidas. Confirma con el operador el peso admitido y el amarre de la unidad que te asignen.' },
    ],
    action: { label: 'Comparar contenedores', path: '/contenedores' },
    next: { label: 'Ver cómo se consulta un envío', path: '/seguimiento-maritimo' },
  },
  'operacion-de-flota': {
    group: 'Plataforma',
    title: 'Operación de flota',
    intro: 'Quién registra cada movimiento, dónde se ve una alerta y quién mantiene los datos del viaje.',
    photo: { src: 'assets/web/operacion-grua-rotterdam.webp', alt: 'Spreader de una grúa pórtico levantando un contenedor sobre la terminal',
      credit: 'Bernd Dittrich', url: 'https://unsplash.com/photos/06axNInHp-I' },
    highlight: { label: 'Tres equipos', text: 'Operación, Gerencia y Administración.' },
    questions: [
      { title: '¿Dónde veo mis contenedores como cliente?', text: 'En el portal web, abre Mis envíos. Allí verás los embarques asociados a tu cuenta.' },
      { title: '¿Qué datos ayudan a identificar una incidencia?', text: 'Incluye el código del contenedor cuando lo tengas, el lugar y una descripción breve de lo ocurrido.' },
    ],
    action: { label: 'Acceder a NaviPort', path: '/servicios', query: { acceso: 'login' } },
    next: { label: 'Conoce el seguimiento para clientes', path: '/seguimiento-maritimo' },
  },
};

/** Las cuatro guías comparten cabecera con foto, preguntas y enlace a la siguiente; el cuerpo es propio de cada una. */
@Component({
  selector: 'app-guia-web',
  imports: [ContenedorPlanoComponent, GuiaFlotaComponent, GuiaPrepararComponent, GuiaRutasComponent, GuiaSeguimientoComponent, IonIcon, RouterLink, WebFrameComponent],
  templateUrl: './guia.page.html',
  styleUrl: './guia.page.scss',
})
export class GuiaPage {
  readonly seccion = input.required<GuideSection>();
  readonly guide = computed(() => guides[this.seccion()]);
  readonly icons = { arrowForward, chevronDown };
  /** Equipo del plano de cabecera (estándar de 20 pies). */
  readonly reference = equipment[0];
}
