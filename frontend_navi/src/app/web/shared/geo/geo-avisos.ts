import { Injectable, signal } from '@angular/core';

export interface Aviso { id: number; titulo: string; detalle: string; nivel: 'info' | 'alerta' }

/** Avisos breves sobre el mapa: se ven los tres últimos y se retiran solos. */
@Injectable()
export class GeoAvisos {
  private siguiente = 0;
  readonly lista = signal<readonly Aviso[]>([]);

  avisar(titulo: string, detalle: string, nivel: Aviso['nivel']): void {
    const id = ++this.siguiente;
    this.lista.update(lista => [...lista.slice(-2), { id, titulo, detalle, nivel }]);
    setTimeout(() => this.cerrar(id), nivel === 'alerta' ? 8000 : 5000);
  }

  cerrar(id: number): void {
    this.lista.update(lista => lista.filter(aviso => aviso.id !== id));
  }
}
