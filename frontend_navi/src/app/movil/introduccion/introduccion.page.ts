import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { IonContent, IonIcon } from '@ionic/angular';

interface IntroSlide {
  prefix: string;
  highlight: string;
  description: string;
  image: string;
  imageAlt: string;
}

const INTRO_SLIDES: IntroSlide[] = [
  {
    prefix: 'Importaciones Fáciles, ',
    highlight: 'Negocios Inteligentes',
    description:
      'Rastrea tus contenedores desde Shanghai y Miami hasta Guayaquil en tiempo real y sin complicaciones aduaneras.',
    image: 'assets/figma/ship-intro.png',
    imageAlt: 'Buque portacontenedores de NaviPort',
  },
  {
    prefix: 'Inspección guiada ',
    highlight: 'en Muelle',
    description:
      'Fotografía la etiqueta: NaviPort propone el código automáticamente. Confirma la lectura, registra el sello y añade evidencia; el sistema valida el contenedor.',
    image: 'assets/figma/container-inspector.png',
    imageAlt: 'Operador inspeccionando un contenedor en el muelle',
  },
  {
    prefix: 'Control Total de ',
    highlight: 'Flota y Analítica',
    description:
      'KPIs de puntualidad, alertas críticas en vivo y administración integral de buques, puertos y viajes.',
    image: 'assets/figma/ship-analytics.png',
    imageAlt: 'Panel de analítica de flota y viajes marítimos',
  },
];

@Component({
  selector: 'app-introduccion',
  templateUrl: './introduccion.page.html',
  styleUrls: ['./introduccion.page.scss'],
  imports: [IonContent, IonIcon],
})
/**
 * La introducción nunca navega sola: aunque haya una sesión móvil guardada, se muestra hasta que el usuario
 * empieza. Así, entrar desde la web (también al recargar el frame un emulador o una extensión) no abre la cuenta
 * anterior. El acceso, al que lleva «comenzar», es quien entra al inicio si la sesión móvil es real.
 */
export class IntroduccionPage {
  private readonly router = inject(Router);

  readonly slides = INTRO_SLIDES;
  readonly activeSlideIndex = signal(0);
  readonly currentSlide = computed(() => this.slides[this.activeSlideIndex()]);
  readonly dragProgress = signal(0);
  readonly dragOffset = signal(0);
  readonly dragging = signal(false);
  private gestureStart: { x: number; y: number } | null = null;
  private sliderPointerId: number | null = null;
  private sliderMaxOffset = 0;

  selectSlide(index: number): void {
    this.activeSlideIndex.set(Math.max(0, Math.min(this.slides.length - 1, index)));
    this.resetSlider();
  }

  onTouchStart(event: TouchEvent): void {
    if (event.touches.length !== 1 || this.isInteractiveTarget(event.target)) return;
    const touch = event.touches[0];
    this.gestureStart = { x: touch.clientX, y: touch.clientY };
  }

  onTouchEnd(event: TouchEvent): void {
    const touch = event.changedTouches[0];
    if (touch) this.finishSwipe(touch.clientX, touch.clientY);
  }

  onMouseStart(event: MouseEvent): void {
    if (event.button !== 0 || this.isInteractiveTarget(event.target)) return;
    this.gestureStart = { x: event.clientX, y: event.clientY };
  }

  onMouseEnd(event: MouseEvent): void {
    this.finishSwipe(event.clientX, event.clientY);
  }

  onGestureCancel(): void {
    this.gestureStart = null;
  }

  onSliderPointerDown(event: PointerEvent): void {
    if (event.button > 0) return;
    if (!(event.target instanceof Element) || !event.target.closest('.slider-thumb')) return;
    const slider = event.currentTarget as HTMLButtonElement;
    this.sliderPointerId = event.pointerId;
    this.dragging.set(true);
    slider.setPointerCapture(event.pointerId);
    this.updateSliderProgress(event);
  }

  onSliderPointerMove(event: PointerEvent): void {
    if (event.pointerId === this.sliderPointerId) this.updateSliderProgress(event);
  }

  onSliderPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.sliderPointerId) return;
    this.updateSliderProgress(event);
    const completed = this.dragProgress() >= 0.88;
    this.sliderPointerId = null;
    this.dragging.set(false);
    if (completed) {
      // El pulgar termina en el extremo y el relleno cubre todo el riel mientras se abre la app.
      this.dragProgress.set(1);
      this.dragOffset.set(this.sliderMaxOffset);
      void this.startApp();
    } else {
      this.resetSlider();
    }
  }

  onSliderPointerCancel(): void {
    // `lostpointercapture` también llega justo después de soltar: si el gesto ya terminó, no se reinicia.
    if (this.sliderPointerId === null) return;
    this.sliderPointerId = null;
    this.resetSlider();
  }

  onSliderClick(event: MouseEvent): void {
    if (event.detail === 0) void this.startApp();
  }

  private isInteractiveTarget(target: EventTarget | null): boolean {
    if (
      target instanceof Element &&
      target.closest('button, ion-button, a, input, textarea, select')
    ) {
      return true;
    }
    return false;
  }

  private finishSwipe(endX: number, endY: number): void {
    const start = this.gestureStart;
    this.gestureStart = null;
    if (!start) return;

    const deltaX = endX - start.x;
    const deltaY = endY - start.y;
    if (Math.abs(deltaX) < 45 || Math.abs(deltaX) <= Math.abs(deltaY)) return;

    const direction = deltaX < 0 ? 1 : -1;
    this.selectSlide(
      Math.max(0, Math.min(this.slides.length - 1, this.activeSlideIndex() + direction)),
    );
  }

  private updateSliderProgress(event: PointerEvent): void {
    const slider = event.currentTarget as HTMLButtonElement;
    const rect = slider.getBoundingClientRect();
    // Riel interior: 7 px de margen a cada lado y un pulgar de 50 px.
    const maxOffset = Math.max(0, rect.width - 64);
    this.sliderMaxOffset = maxOffset;
    const progress = maxOffset ? Math.max(0, Math.min(1, (event.clientX - rect.left - 32) / maxOffset)) : 0;
    this.dragProgress.set(progress);
    this.dragOffset.set(maxOffset * progress);
  }

  private resetSlider(): void {
    this.dragProgress.set(0);
    this.dragOffset.set(0);
    this.dragging.set(false);
  }

  async startApp(): Promise<void> {
    await this.router.navigateByUrl(
      Capacitor.isNativePlatform() ? '/login' : '/login-movil',
    );
  }
}
