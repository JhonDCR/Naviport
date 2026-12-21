import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { chevronBack, chevronForward, pause, play } from 'ionicons/icons';

interface Stage {
  title: string;
  status: string;
  tone: 'pending' | 'info' | 'port' | 'done';
  text: string;
  src: string;
  alt: string;
  credit: string;
  creditUrl: string;
}

/**
 * Carrusel con las etapas reales de un viaje y el estado que muestra NaviPort en cada una.
 * Avanza solo cuando termina la barra de la etapa activa (animación CSS), así que con movimiento
 * reducido no se mueve: el visitante cambia de etapa con las pestañas, las flechas o deslizando.
 */
@Component({
  selector: 'app-viaje-carousel',
  imports: [IonIcon],
  templateUrl: './viaje-carousel.component.html',
  styleUrl: './viaje-carousel.component.scss',
})
export class ViajeCarouselComponent {
  readonly icons = { chevronBack, chevronForward, pause, play };
  readonly index = signal(0);
  readonly playing = signal(true);
  readonly current = computed(() => this.stages[this.index()]);
  private startX: number | null = null;

  readonly stages: readonly Stage[] = [
    {
      title: 'Patio de origen', status: 'Programado', tone: 'pending',
      text: 'La carga espera en el patio de Shanghái o Miami. El viaje ya tiene buque y fecha de zarpe asignados.',
      src: 'assets/web/patio-contenedores-frankfurt.webp',
      alt: 'Contenedores apilados en un patio de carga junto a un camión con remolque',
      credit: 'Bernd Dittrich', creditUrl: 'https://unsplash.com/photos/Xk1IfNnEhRA',
    },
    {
      title: 'Estiba y zarpe', status: 'En ruta', tone: 'info',
      text: 'La grúa sube el contenedor al buque. Con el zarpe registrado empieza a contar la llegada estimada.',
      src: 'assets/web/operacion-grua-rotterdam.webp',
      alt: 'Spreader de una grúa pórtico levantando un contenedor sobre la terminal',
      credit: 'Bernd Dittrich', creditUrl: 'https://unsplash.com/photos/06axNInHp-I',
    },
    {
      title: 'Arribo a Guayaquil', status: 'En puerto', tone: 'port',
      text: 'El buque atraca y descarga. Si hubo demora, el historial lo muestra y la fecha estimada se actualiza.',
      src: 'assets/web/terminal-nocturna-vancouver.webp',
      alt: 'Buque portacontenedores atracado de noche bajo grúas en una terminal iluminada',
      credit: 'Albert Stoynov', creditUrl: 'https://unsplash.com/photos/oL3wEM0JEwQ',
    },
    {
      title: 'Retiro de la carga', status: 'Completado', tone: 'done',
      text: 'El contenedor sale de la terminal en camión y el envío queda cerrado en Mis envíos.',
      src: 'assets/web/retiro-camiones-manila.webp',
      alt: 'Camiones con contenedores circulando frente a pilas de contenedores en una terminal',
      credit: 'PortCalls Asia', creditUrl: 'https://unsplash.com/photos/w0U2ckN9wig',
    },
  ];

  go(index: number): void {
    const total = this.stages.length;
    this.index.set((index + total) % total);
  }

  step(delta: number): void {
    this.go(this.index() + delta);
  }

  /** Teclado en la lista de etapas: flechas, Inicio y Fin mueven la etapa y el foco. */
  onTabKey(event: KeyboardEvent): void {
    const keys: Record<string, number> = {
      ArrowRight: this.index() + 1, ArrowDown: this.index() + 1,
      ArrowLeft: this.index() - 1, ArrowUp: this.index() - 1,
      Home: 0, End: this.stages.length - 1,
    };
    const target = keys[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.go(target);
    const list = event.currentTarget as HTMLElement;
    list.querySelectorAll<HTMLElement>('[role="tab"]')[this.index()]?.focus();
  }

  onPointerDown(event: PointerEvent): void {
    this.startX = event.clientX;
  }

  onPointerUp(event: PointerEvent): void {
    if (this.startX === null) return;
    const delta = event.clientX - this.startX;
    this.startX = null;
    if (Math.abs(delta) > 48) this.step(delta < 0 ? 1 : -1);
  }
}
