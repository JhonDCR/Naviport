import { DestroyRef, Directive, ElementRef, effect, inject, input } from '@angular/core';

const duracionMs = 700;

/** Cifra que cuenta hasta su valor al aparecer y al cambiar. Con movimiento reducido se escribe directa. */
@Directive({ selector: '[appConteo]' })
export class ConteoDirective {
  readonly appConteo = input.required<number | null | undefined>();
  readonly formato = input.required<(valor: number) => string>();
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private actual = 0;
  private cuadro = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => cancelAnimationFrame(this.cuadro));
    effect(() => {
      const [hasta, formato] = [this.appConteo(), this.formato()];
      cancelAnimationFrame(this.cuadro);
      if (typeof hasta !== 'number' || !Number.isFinite(hasta)) { this.elemento.textContent = '—'; return; }
      const desde = this.actual;
      const quieto = typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (quieto || desde === hasta) { this.actual = hasta; this.elemento.textContent = formato(hasta); return; }
      // Mientras cuenta se muestran valores con la misma precisión que el final.
      const entero = Number.isInteger(hasta);
      let inicio = 0;
      const paso = (ahora: number) => {
        inicio ||= ahora;
        const t = Math.min(1, (ahora - inicio) / duracionMs);
        const valor = desde + (hasta - desde) * (1 - (1 - t) ** 3);
        this.actual = t === 1 ? hasta : entero ? Math.round(valor) : valor;
        this.elemento.textContent = formato(this.actual);
        if (t < 1) this.cuadro = requestAnimationFrame(paso);
      };
      this.cuadro = requestAnimationFrame(paso);
    });
  }
}
