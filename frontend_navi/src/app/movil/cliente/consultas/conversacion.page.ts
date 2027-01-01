import { afterRenderEffect, Component, computed, DestroyRef, ElementRef, inject, input, signal, viewChild, effect } from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { NaviportApiService } from '../../../core/naviport-api.service';
import { fechaCorta, fechaYHora } from '../../../shared/fecha-corta.pipe';
import { conversacion, estadoParaCliente, isTicket, type Ticket } from '../../../shared/soporte/conversacion';
import { codigoVisible } from '../../demo.pipe';
import { fechaBreve } from '../../llegada';

const CADA_MS = 8_000;

/** Chat de una consulta: lo que escribe la persona a la derecha y lo que responde NaviPort a la izquierda. */
@Component({
  selector: 'app-conversacion',
  imports: [IonIcon],
  template: `
    <header>
      <button type="button" class="c-icono" aria-label="Volver" (click)="volver()"><ion-icon name="arrow-back" aria-hidden="true"></ion-icon></button>
      <div><h1>{{ ticket()?.asunto ?? 'Consulta' }}</h1><p>{{ subtitulo() }}</p></div>
    </header>
    @if (ticket()) {
      <ol aria-live="polite">
        @for (m of mensajes(); track $index) {
          @if (m.dia) { <li class="dia">{{ m.dia }}</li> }
          <li [class.mio]="m.mio"><p>{{ m.texto }}</p><small>{{ m.mio ? '' : m.nombre + ', ' }}{{ m.hora }}</small></li>
        }
        <li #fin class="fin" aria-hidden="true"></li>
      </ol>
      @if (cerrada()) {
        <p class="nota">Esta consulta está cerrada. Si necesitas algo más, abre una nueva.</p>
      } @else {
        @if (error()) { <p class="nota es-error" role="alert">{{ error() }}</p> }
        <form (submit)="$event.preventDefault(); enviar()">
          <textarea rows="1" maxlength="1000" placeholder="Escribe un mensaje" aria-label="Mensaje" [value]="borrador()" (input)="borrador.set($any($event.target).value)"></textarea>
          <button type="submit" aria-label="Enviar" [disabled]="enviando() || !borrador().trim()"><ion-icon name="send" aria-hidden="true"></ion-icon></button>
        </form>
      }
    } @else if (fallo()) {
      <div class="c-mensaje" role="alert"><strong>No pudimos abrir la consulta</strong><p>Revisa la conexión y vuelve a intentarlo.</p><button type="button" class="navi-btn navi-btn--primary" (click)="cargar()">Reintentar</button></div>
    } @else { <div class="c-carga" role="status" aria-label="Cargando la conversación"><span class="navi-skeleton" style="height: 60px"></span><span class="navi-skeleton" style="height: 90px"></span></div> }
  `,
  styles: `
    /* El shell pone display: block a sus pantallas; el chat reparte el alto. */
    :host(app-conversacion) { display: flex !important; flex-direction: column; min-height: 100dvh; box-sizing: border-box; padding: 0 var(--m-page-x); background: var(--m-bg); color: var(--m-ink); }
    header { position: sticky; z-index: 2; top: 0; display: flex; align-items: center; gap: 6px; margin: 0 calc(-1 * var(--m-page-x)); padding: calc(8px + env(safe-area-inset-top, 0px)) var(--m-page-x) 8px 8px; border-bottom: 1px solid var(--m-line); background: var(--m-surface); div { min-width: 0; } }
    h1 { margin: 0; overflow: hidden; font-size: 17px; font-weight: 600; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
    header p { margin: 0; color: var(--m-ink-2); font-size: 13px; }
    ol { display: flex; flex: 1; flex-direction: column; justify-content: flex-end; gap: 10px; margin: 0; padding: 18px 0; list-style: none; }
    li { display: grid; gap: 3px; max-width: 84%; }
    li p { margin: 0; padding: 10px 14px; border-radius: 18px 18px 18px 5px; background: var(--m-surface); font-size: 15px; line-height: 1.45; overflow-wrap: anywhere; white-space: pre-line; }
    li small { padding: 0 4px; color: var(--m-ink-2); font-size: 12px; }
    .mio { align-self: flex-end; p { border-radius: 18px 18px 5px 18px; background: #0057ff; color: #fff; } small { text-align: right; } }
    .dia { align-self: center; padding: 6px 0; color: var(--m-ink-2); font-size: 13px; }
    .fin { height: 1px; }
    form { position: sticky; bottom: 0; display: flex; align-items: flex-end; gap: 8px; margin: 0 calc(-1 * var(--m-page-x)); padding: 10px var(--m-page-x) calc(10px + env(safe-area-inset-bottom, 0px)); border-top: 1px solid var(--m-line); background: var(--m-surface); }
    textarea { flex: 1; min-width: 0; min-height: 48px; max-height: 130px; padding: 13px 16px; border: 0; border-radius: 24px; outline: 0; background: var(--m-surface-2); color: var(--m-ink); font: inherit; font-size: 16px; line-height: 22px; resize: none; field-sizing: content; box-sizing: border-box; }
    form button { display: grid; flex: none; place-items: center; width: 48px; height: 48px; padding: 0; border: 0; border-radius: 50%; background: #0057ff; color: #fff; font-size: 20px; &:disabled { background: var(--m-surface-2); color: var(--m-ink-3); } }
    .nota { margin: 0; padding: 12px 0 calc(20px + env(safe-area-inset-bottom, 0px)); color: var(--m-ink-2); font-size: 14px; }
    .es-error { padding-bottom: 12px; color: var(--m-danger); }
    .c-carga { display: grid; gap: 12px; padding-top: 20px; }
  `,
})
export class ConversacionPage {
  private readonly api = inject(NaviportApiService);
  private readonly router = inject(Router);
  private readonly fin = viewChild<ElementRef<HTMLElement>>('fin');

  readonly id = input.required<string>();
  readonly rol = input<'cliente' | 'operador'>('cliente');
  readonly ticket = signal<Ticket | null>(null);
  readonly fallo = signal(false);
  readonly borrador = signal('');
  readonly enviando = signal(false);
  readonly error = signal('');

  readonly cerrada = computed(() => this.ticket()?.estado === 'cerrado');
  readonly subtitulo = computed(() => {
    const t = this.ticket();
    return t ? [estadoParaCliente(t).label, t.codigoContenedor && codigoVisible(t.codigoContenedor)].filter(Boolean).join(', ') : '';
  });
  readonly mensajes = computed(() => {
    const t = this.ticket();
    let anterior = '';
    return t ? conversacion(t).map((m) => {
      const fecha = m.fecha ? fechaCorta(m.fecha) : '';
      const cambia = fecha !== anterior;
      anterior = fecha;
      return { mio: m.autor === 'usuario', nombre: m.nombre, texto: m.texto, hora: m.fecha ? fechaYHora(m.fecha).split(' · ')[1] : '', dia: cambia && fecha ? fechaBreve(fecha) : '' };
    }) : [];
  });
  private readonly total = computed(() => this.mensajes().length);

  constructor() {
    effect(() => { this.id(); void this.cargar(); });
    afterRenderEffect(() => { if (this.total()) this.fin()?.nativeElement.scrollIntoView({ block: 'end' }); });
    const reloj = setInterval(() => { if (!document.hidden && !this.enviando() && !this.cerrada()) void this.cargar(); }, CADA_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(reloj));
  }

  async cargar(): Promise<void> {
    try {
      this.poner(await this.api.get<unknown>(`/soporte/${encodeURIComponent(this.id())}`));
      this.fallo.set(false);
    } catch {
      this.fallo.set(true);
    }
  }

  async enviar(): Promise<void> {
    const texto = this.borrador().trim();
    if (!texto || this.enviando()) return;
    this.enviando.set(true);
    this.error.set('');
    try {
      this.poner(await this.api.post<unknown>(`/soporte/${encodeURIComponent(this.id())}/mensajes`, { texto }));
      this.borrador.set('');
    } catch {
      this.error.set('No se envió. Tu mensaje sigue aquí, inténtalo otra vez.');
    } finally {
      this.enviando.set(false);
    }
  }

  private poner(dato: unknown): void {
    if (isTicket(dato)) this.ticket.set(dato);
    else throw new Error('Consulta con formato inesperado');
  }

  volver(): void {
    void this.router.navigateByUrl(`/${this.rol()}/consultas`);
  }
}
