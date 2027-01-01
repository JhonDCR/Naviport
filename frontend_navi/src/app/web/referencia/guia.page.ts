import { Component, computed, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { arrowDown } from 'ionicons/icons';
import { GuiaFlotaComponent } from './guias/guia-flota.component';
import { GuiaPrepararComponent } from './guias/guia-preparar.component';
import { GuiaRutasComponent } from './guias/guia-rutas.component';
import { GuiaSeguimientoComponent } from './guias/guia-seguimiento.component';
import { ContenedorPlanoComponent } from './contenedor-plano.component';
import { equipment } from './equipos';
import { irA } from './ir-a';
import { PreguntasComponent, type Pregunta } from './preguntas.component';
import { SiguienteComponent } from './siguiente.component';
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
  questions: Pregunta[];
  /** La acción principal ocurre en la propia página: baja hasta la herramienta. */
  action: { label: string; section: string };
  /** Recorrido en un solo sentido: rutas, contenedores, preparar, seguimiento y operación, que es la última. */
  next?: { label: string; path: string };
}

type GuideSection = 'rutas-maritimas' | 'seguimiento-maritimo' | 'preparar-embarque' | 'operacion-de-flota';

const guides: Record<GuideSection, GuideEntry> = {
  'rutas-maritimas': {
    group: 'Servicios',
    title: 'Rutas marítimas hacia Guayaquil',
    intro: 'Calcula cuándo llegaría tu carga desde Shanghái o Miami, mira por dónde pasa y qué puede retrasarla.',
    photo: { src: 'assets/web/terminal-nocturna-vancouver.webp', alt: 'Terminal de contenedores iluminada de noche con un buque atracado bajo las grúas',
      credit: 'Albert Stoynov', url: 'https://unsplash.com/photos/oL3wEM0JEwQ' },
    highlight: { label: 'Puerto de llegada', text: 'Guayaquil, Ecuador · ECGYE' },
    questions: [
      { title: '¿La fecha que calculo es la definitiva?', text: 'No. Es el tiempo de navegación a la velocidad que eliges. Cuando tengas un envío, tu cuenta muestra la fecha prevista de ese buque y te avisa si cambia.' },
      { title: '¿Por qué Miami tarda tanto menos?', text: 'Está mucho más cerca: el trayecto es varias veces más corto que cruzar el Pacífico, aunque incluya el Canal de Panamá.' },
      { title: '¿Un buque más rápido es siempre mejor?', text: 'Llega antes, pero gasta más combustible y suele costar más. Muchas navieras prefieren navegar despacio y cumplir la fecha.' },
      { title: '¿Traen carga desde otros puertos?', text: 'Por ahora NaviPort trabaja con salidas desde Shanghái y Miami hacia Guayaquil.' },
    ],
    action: { label: 'Calcular mi llegada', section: 'rutas-calculo' },
    next: { label: 'Elige el contenedor para tu carga', path: '/contenedores' },
  },
  'seguimiento-maritimo': {
    group: 'Servicios',
    title: 'Seguimiento de embarques',
    intro: 'Comprueba el código de tu contenedor y aprende a leer su ficha en un minuto.',
    photo: { src: 'assets/web/buque-portacontenedores.webp', alt: 'Vista aérea de un buque cargado de contenedores en mar abierto',
      credit: 'Bent Van Aeken', url: 'https://unsplash.com/photos/an-aerial-view-of-a-cargo-ship-in-the-ocean-0A7YwYhZhWw' },
    highlight: { label: 'Lo que necesitas', text: 'El código de tu contenedor' },
    questions: [
      { title: '¿Qué significa un evento pendiente?', text: 'Busca la etiqueta de cada movimiento en el historial. Si aparece Pendiente, el evento aún no figura como completado.' },
      { title: '¿Mi proveedor puede ver mi envío?', text: 'No. Cada cliente ve solo los envíos de su cuenta. Si quieres compartir un dato, eres tú quien lo envía.' },
      { title: '¿Por qué no aparece mi contenedor?', text: 'Revisa el código, limpia los filtros y comprueba que hayas iniciado sesión con la cuenta asociada a ese embarque.' },
      { title: '¿Qué tan exacta es la llegada estimada?', text: 'Se calcula con el último movimiento registrado del viaje y puede cambiar si el buque se retrasa; la ficha muestra siempre la más reciente.' },
    ],
    action: { label: 'Comprobar mi código', section: 'seg-codigo' },
    next: { label: 'Mira quién registra cada movimiento', path: '/operacion-de-flota' },
  },
  'preparar-embarque': {
    group: 'Contenedores',
    title: 'Cómo preparar la carga',
    intro: 'Calcula cuánto espacio necesitas, reúne los datos una sola vez y llega a la aduana con los papeles completos.',
    photo: { src: 'assets/web/patio-contenedores-frankfurt.webp', alt: 'Contenedores apilados en un patio de carga junto a un camión con remolque',
      credit: 'Bernd Dittrich', url: 'https://unsplash.com/photos/Xk1IfNnEhRA' },
    plate: true,
    highlight: { label: 'Empieza por la puerta', text: 'Suele ser más pequeña que el interior.' },
    questions: [
      { title: '¿Qué pasa si el bulto cabe dentro pero no pasa por la puerta?', text: 'Consulta cómo se cargará la pieza antes de confirmar el equipo. El catálogo incluye opciones con acceso superior o abierto.' },
      { title: '¿Puedo traer poca carga?', text: 'Sí. Se llama carga compartida: varios importadores dividen un contenedor y cada uno paga su parte. Tarda un poco más porque hay que juntar y separar la mercancía.' },
      { title: '¿Necesito un agente de aduana?', text: 'La SENAE permite declarar por tu cuenta o con un agente autorizado. Si es tu primera importación, un agente evita errores que después cuestan días.' },
      { title: '¿Por qué insisten tanto en el peso?', text: 'El peso real decide dónde va el contenedor dentro del buque. Un dato falso pone en riesgo a la tripulación y puede dejar tu carga en tierra.' },
    ],
    action: { label: 'Calcular mi espacio', section: 'prep-espacio' },
    next: { label: 'Aprende a seguir tu envío', path: '/seguimiento-maritimo' },
  },
  'operacion-de-flota': {
    group: 'Plataforma',
    title: 'Operación de flota',
    intro: 'Lo que un operador registra en el muelle llega a tu pantalla. Así se mueve un dato, de mano en mano.',
    photo: { src: 'assets/web/operacion-grua-rotterdam.webp', alt: 'Spreader de una grúa pórtico levantando un contenedor sobre la terminal',
      credit: 'Bernd Dittrich', url: 'https://unsplash.com/photos/06axNInHp-I' },
    highlight: { label: 'Tres equipos', text: 'Operación, Gerencia y Administración.' },
    questions: [
      { title: '¿Quién puede cambiar la fecha de mi envío?', text: 'Solo Administración. Cada cambio queda registrado con la persona y la hora.' },
      { title: '¿Qué pasa si encuentran mi contenedor con daños?', text: 'El operador lo reporta en ese momento con una foto y Gerencia recibe la alerta para darle seguimiento.' },
      { title: '¿Un empleado puede ver todo?', text: 'No. Cada persona entra con su cuenta y solo ve las funciones de su puesto.' },
    ],
    action: { label: 'Ver un ejemplo', section: 'flota-flujo' },
  },
};

/** Las cuatro guías comparten cabecera con foto, preguntas y la siguiente del recorrido; el cuerpo es propio de cada una. */
@Component({
  selector: 'app-guia-web',
  imports: [ContenedorPlanoComponent, GuiaFlotaComponent, GuiaPrepararComponent, GuiaRutasComponent, GuiaSeguimientoComponent, IonIcon, PreguntasComponent, SiguienteComponent, WebFrameComponent],
  templateUrl: './guia.page.html',
})
export class GuiaPage {
  readonly seccion = input.required<GuideSection>();
  readonly guide = computed(() => guides[this.seccion()]);
  readonly icons = { arrowDown };
  readonly irA = irA;
  /** Equipo del plano de cabecera (estándar de 20 pies). */
  readonly reference = equipment[0];
}
