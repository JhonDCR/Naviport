import { inject, Injectable } from '@angular/core';
import { anclaEtiqueta } from './geo-dibujo';
import { GeoEstado } from './geo-estado';
import { GeoLienzo } from './geo-lienzo';
import type { TipoPunto } from './geo.models';

export interface Caja { x1: number; x2: number; y1: number; y2: number }

/** Zoom desde el que se muestra el nombre de cada tipo de punto; las colisiones se resuelven por prioridad. */
const zoomEtiqueta: Record<TipoPunto, number> = { puerto: 1.4, control: 2.4, alerta: 3, waypoint: 4 };
const prioridadTipo: Record<TipoPunto, number> = { puerto: 0, control: 1, alerta: 2, waypoint: 3 };
/** Separación (px) entre la figura y su etiqueta. */
export const separacionEtiquetaPx = 8;

export function choca(caja: Caja, ocupadas: readonly Caja[]): boolean {
  return ocupadas.some(otra => caja.x1 < otra.x2 && caja.x2 > otra.x1 && caja.y1 < otra.y2 && caja.y2 > otra.y1);
}

/**
 * Nombres de puntos y figuras sin solaparse: cada tipo aparece desde un zoom y, si dos etiquetas chocan en pantalla,
 * se queda la de mayor prioridad (seleccionado, puerto, control, alerta, waypoint y, al final, las figuras).
 */
@Injectable()
export class GeoEtiquetas {
  private readonly estado = inject(GeoEstado);
  private readonly lienzo = inject(GeoLienzo);
  private pendiente = false;

  /** Reparte las etiquetas en el siguiente fotograma, una sola vez aunque se pida varias. */
  programar(): void {
    if (this.pendiente) return;
    this.pendiente = true;
    requestAnimationFrame(() => {
      this.pendiente = false;
      const ocupadas: Caja[] = [];
      this.ajustarPuntos(ocupadas);
      this.ajustarFiguras(ocupadas);
    });
  }

  private ajustarPuntos(ocupadas: Caja[]): void {
    const mapa = this.lienzo.mapa;
    if (!mapa) return;
    const zoom = mapa.getZoom();
    const seleccionado = this.estado.seleccion()?.id ?? this.estado.borrador()?.id ?? null;
    const orden = [...this.estado.puntos()].sort((a, b) =>
      Number(b.id === seleccionado) - Number(a.id === seleccionado) || prioridadTipo[a.tipo] - prioridadTipo[b.tipo]);
    for (const punto of orden) {
      const elemento = this.lienzo.marcadoresPunto.get(punto.id)?.getElement();
      if (!elemento) continue;
      let visible = punto.id === seleccionado || zoom >= zoomEtiqueta[punto.tipo];
      if (visible) {
        const { x, y } = mapa.project([punto.lng, punto.lat]);
        const mitad = Math.max(16, 8 + (punto.codigo ?? punto.nombre).length * 3.4);
        const caja = { x1: x - mitad, x2: x + mitad, y1: y - 52, y2: y + 2 };
        if (choca(caja, ocupadas) && punto.id !== seleccionado) visible = false;
        else ocupadas.push(caja);
      }
      elemento.classList.toggle('sin-etiqueta', !visible);
    }
  }

  /** La figura activa va primero; si las demás chocan con un nombre de punto o con otra figura, se ocultan. */
  private ajustarFiguras(ocupadas: Caja[]): void {
    const mapa = this.lienzo.mapa;
    if (!mapa) return;
    const activa = this.estado.figuraActiva();
    const figuras = [...this.estado.figuras()].sort((a, b) => Number(b.id === activa) - Number(a.id === activa));
    for (const figura of figuras) {
      const elemento = this.lienzo.marcadoresFigura.get(figura.id)?.getElement();
      if (!elemento) continue;
      const { x, y } = mapa.project(anclaEtiqueta(figura.anillo));
      const mitad = elemento.offsetWidth / 2 + 4;
      const caja = { x1: x - mitad, x2: x + mitad, y1: y + separacionEtiquetaPx - 2, y2: y + separacionEtiquetaPx + elemento.offsetHeight + 2 };
      const oculta = choca(caja, ocupadas) && figura.id !== activa;
      elemento.classList.toggle('oculta', oculta);
      if (!oculta) ocupadas.push(caja);
    }
  }
}
