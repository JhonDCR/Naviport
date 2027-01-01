import { Component, ElementRef, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { searchOutline } from 'ionicons/icons';
import { WebSessionService } from '../acceso/web-session.service';
import { readWebData, webRequest } from '../shared/api/web-api';
import { normalize, shipmentRoute, shipmentState, shipmentTone, type EnvioWeb } from './envio';

const maxResults = 5;

/** Búsqueda rápida: muestra los envíos mientras se escribe y abre el elegido; «Ver todos» lleva a la lista filtrada. */
@Component({
  selector: 'app-buscar-envio',
  imports: [IonIcon],
  host: { '(focusout)': 'leave($event)' },
  template: `
    <form role="search" (submit)="$event.preventDefault(); submit()">
      <ion-icon [icon]="icon" aria-hidden="true" />
      <input #query type="search" enterkeyhint="search" aria-label="Buscar envío" placeholder="Contenedor, buque o puerto" autocomplete="off" role="combobox"
        aria-controls="resultados-envio" [attr.aria-expanded]="open()" [attr.aria-activedescendant]="active() >= 0 ? 'resultado-' + active() : null"
        [value]="text()" (focus)="focused.set(true); load()" (input)="text.set(query.value)" (keydown)="key($event)">
    </form>
    @if (open()) {
      <div class="results" id="resultados-envio" role="listbox" aria-label="Envíos encontrados">
        @for (item of results(); track item.id) {
          <button type="button" role="option" tabindex="-1" [id]="'resultado-' + $index" [attr.aria-selected]="active() === $index" (pointerenter)="active.set($index)" (click)="see(item.id)">
            <span><strong>{{ item.codigoContenedor }}</strong><small>{{ route(item.viaje) }}</small></span>
            <span class="state" [attr.data-tone]="tone(item.viaje)">{{ state(item.viaje) }}</span>
          </button>
        }
        @if (matches().length > results().length) {
          <button type="button" class="all" tabindex="-1" (click)="go()">Ver los {{ matches().length }} envíos</button>
        } @else if (!matches().length) {
          <p>{{ loads() ? 'Ningún envío coincide con «' + text().trim() + '».' : 'Buscando…' }}</p>
        }
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; min-width: 0; }
    form { display: flex; align-items: center; gap: 8px; height: 40px; padding-inline: 12px; border: 1px solid transparent; border-radius: 99px; background: var(--navi-bg-app); color: var(--g-muted); transition: border-color 150ms, background-color 150ms, box-shadow 150ms; }
    form:hover { border-color: var(--web-line); }
    form:focus-within { border-color: var(--web-link); background: var(--navi-surface-card); box-shadow: 0 0 0 3px color-mix(in srgb, var(--web-link) 18%, transparent); }
    ion-icon { flex: none; font-size: 1.05rem; }
    form input:is(:focus, :focus-visible) { outline: none; }
    input { width: 100%; min-width: 0; padding: 0; border: 0; appearance: none; background: transparent; color: var(--g-ink); font: inherit; font-size: .86rem; }
    .results { position: absolute; z-index: 20; top: calc(100% + 8px); right: 0; width: max(100%, 380px); padding: 6px; border: 1px solid var(--web-line); border-radius: 14px; background: var(--navi-surface-card); box-shadow: var(--web-overlay-shadow); }
    .results button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 9px 12px; border: 0; border-radius: 9px; background: none; color: var(--g-ink); font: inherit; text-align: start; cursor: pointer; }
    .results button:is([aria-selected='true'], .all:hover) { background: color-mix(in srgb, var(--web-link) 9%, transparent); }
    .results strong { display: block; font-size: .9rem; font-weight: 600; }
    .results small { color: var(--g-muted); font-size: .8rem; }
    .results .all { justify-content: center; color: var(--web-link); font-size: .85rem; font-weight: 600; }
    p { padding: 12px; color: var(--g-muted); font-size: .87rem; overflow-wrap: anywhere; }
  `,
})
export class BuscarEnvioComponent {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly session = inject(WebSessionService).session;
  private readonly query = viewChild.required<ElementRef<HTMLInputElement>>('query');
  readonly icon = searchOutline;
  readonly route = shipmentRoute;
  readonly state = shipmentState;
  readonly tone = shipmentTone;
  readonly text = signal('');
  readonly focused = signal(false);
  readonly loads = linkedSignal<unknown, readonly EnvioWeb[] | null>({ source: this.session, computation: () => null });
  readonly open = computed(() => this.focused() && !!this.text().trim());
  readonly matches = computed(() => {
    const term = normalize(this.text().trim());
    return term ? (this.loads() ?? []).filter(({ codigoContenedor, viaje }) =>
      normalize([codigoContenedor, viaje.buque, viaje.origen, viaje.destino].join(' ')).includes(term)) : [];
  });
  readonly results = computed(() => this.matches().slice(0, maxResults));
  /** Resultado elegido con las flechas. */
  readonly active = linkedSignal({ source: this.text, computation: () => -1 });

  /** Una consulta al enfocar; mientras llega se conserva la lista anterior. */
  async load(): Promise<void> {
    const token = this.session()?.accessToken;
    if (!token) return;
    try {
      const response = await webRequest('cargas/mis-cargas', { token });
      const data = response.ok ? await readWebData(response) : null;
      if (Array.isArray(data) && this.session()?.accessToken === token) this.loads.set(data as EnvioWeb[]);
    } catch { /* Sin lista, Intro sigue llevando a Envíos con el texto. */ }
  }

  key(event: KeyboardEvent): void {
    if (event.key === 'Escape') return this.close();
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const total = this.results().length;
    if (!step || !total) return;
    event.preventDefault();
    this.active.update(index => index < 0 && step < 0 ? total - 1 : (index + step + total) % total);
  }

  submit(): void {
    const chosen = this.results()[this.active()] ?? (this.matches().length === 1 ? this.matches()[0] : undefined);
    if (chosen) this.see(chosen.id); else this.go();
  }

  see(id: string): void {
    this.close();
    void this.router.navigate(['/portal-cliente/envios', id]);
  }

  go(): void {
    const buscar = this.text().trim();
    if (!buscar) return;
    this.close();
    void this.router.navigate(['/portal-cliente/envios'], { queryParams: { buscar } });
  }

  leave(event: FocusEvent): void {
    if (!this.host.nativeElement.contains(event.relatedTarget as Node | null)) this.focused.set(false);
  }

  private close(): void {
    this.text.set('');
    this.query().nativeElement.blur();
    this.focused.set(false);
  }
}
