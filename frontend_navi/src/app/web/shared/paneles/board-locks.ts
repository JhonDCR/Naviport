import { Injectable, signal } from '@angular/core';

const locksKey = 'naviport.board-locks';
const maxLocks = 400;

/**
 * Visualizaciones bloqueadas en el editor de este navegador: no se mueven ni cambian de tamaño.
 * El contrato del panel no guarda bloqueos, por eso viven aquí.
 */
@Injectable({ providedIn: 'root' })
export class BoardLocks {
  readonly ids = signal<ReadonlySet<string>>(read());

  has(id: string): boolean {
    return this.ids().has(id);
  }

  toggle(id: string): void {
    const next = new Set(this.ids());
    if (!next.delete(id)) next.add(id);
    this.ids.set(next);
    try { localStorage.setItem(locksKey, JSON.stringify([...next].slice(-maxLocks))); } catch { /* Solo en memoria. */ }
  }
}

function read(): ReadonlySet<string> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(locksKey) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
  } catch {
    return new Set();
  }
}

