import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonSearchbar } from '@ionic/angular';
import { PortadaComponent } from '../../../shared/components/portada/portada.component';
import { Refrescable } from '../../refresco-de-pagina';
import { mismaClave, NOMBRE_RESULTADO, porViaje } from './revision';
import { RevisionService } from './revision.service';

type Filtro = 'faltan' | 'problemas' | 'revisados';

/** Todos los contenedores de los viajes abiertos, por viaje: qué falta revisar y qué salió mal. */
@Component({
  selector: 'app-revision',
  imports: [IonSearchbar, PortadaComponent],
  template: `
    <app-portada foto="terminal" linea="Por revisar" [titulo]="titulo()" [frase]="frase()" volver (atras)="ir('/operador/inicio')" />
    <div class="np-cuerpo">
      @if (revision.contenedores().length) {
        <p class="avance" role="img" [attr.aria-label]="frase()" [style.--p]="revision.avance()"></p>
        <ion-searchbar aria-label="Buscar por contenedor, buque o ruta" placeholder="Contenedor, buque o ruta" searchIcon="search-outline" (ionInput)="busqueda.set($event.detail.value ?? '')"></ion-searchbar>
        <div class="np-chips" role="group" aria-label="Filtrar">
          @for (f of filtros(); track f.id) { <button type="button" [attr.aria-pressed]="filtro() === f.id" (click)="filtro.set(f.id)">{{ f.nombre }}<b>{{ f.total }}</b></button> }
        </div>
        @for (grupo of grupos(); track grupo.viajeId) {
          <div class="viaje"><h2>{{ grupo.buque }}</h2><p>{{ grupo.nota }}</p></div>
          <div class="np-lista">
            @for (c of grupo.contenedores; track c.original) {
              <button type="button" class="np-fila" (click)="ir('/operador/escaner?codigo=' + codificar(c.original))">
                <b>{{ c.codigo }}</b>
                @if (c.resultado) { <em class="np-st {{ nombres[c.resultado].clase }}">{{ nombres[c.resultado].nombre }}</em> } @else { <span class="revisar">Revisar</span> }
              </button>
            }
          </div>
        } @empty { <p class="np-tarjeta vacio">{{ busqueda() ? 'Ningún contenedor coincide con tu búsqueda.' : filtro() === 'faltan' ? 'Ya están todos revisados.' : 'Todavía no hay ninguno.' }}</p> }
      } @else if (revision.estado() === 'cargando') {
        <div class="np-huesos" role="status" aria-label="Cargando los contenedores">@for (n of [1, 2, 3, 4]; track n) { <span class="navi-skeleton" style="height: 62px"></span> }</div>
      } @else {
        <div class="np-hoja np-mensaje">
          @if (revision.estado() === 'fallo') {
            <strong>No pudimos cargar la lista</strong><p>Revisa la conexión y vuelve a intentarlo.</p>
            <button type="button" class="np-btn np-btn--azul" (click)="refrescar()">Reintentar</button>
          } @else { <strong>No hay viajes abiertos</strong><p>Cuando se programe uno, sus contenedores aparecerán aquí.</p> }
        </div>
      }
    </div>
  `,
  styles: `
    .avance { height: 8px; margin: 2px var(--m-page-x) 16px; border-radius: 4px; background: linear-gradient(var(--np-verde), var(--np-verde)) 0 / calc(var(--p) * 100%) 100% no-repeat, var(--np-linea); }
    ion-searchbar { --box-shadow: none; --border-radius: 14px; --background: var(--np-superficie); --color: var(--np-texto); --placeholder-color: var(--np-suave); --placeholder-opacity: 1; --icon-color: var(--np-suave); height: 50px; padding: 0 var(--m-page-x); }
    .viaje { padding: 22px var(--m-page-x) 10px; h2 { margin: 0; font-size: 16px; font-weight: 600; } p { margin: 0; color: var(--np-suave); font-size: 13px; } }
    .np-fila b { font-size: 15.5px; font-weight: 600; }
    .revisar { color: var(--np-azul-texto); font-size: 14px; font-weight: 600; }
    .vacio { margin-top: 16px; color: var(--np-suave); }
  `,
})
export class RevisionPage implements Refrescable {
  private readonly router = inject(Router);
  protected readonly revision = inject(RevisionService);
  protected readonly nombres = NOMBRE_RESULTADO;
  protected readonly codificar = encodeURIComponent;

  readonly filtro = signal<Filtro>('faltan');
  readonly busqueda = signal('');

  private readonly conBusqueda = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const codigo = mismaClave(texto);
    return this.revision.contenedores().filter((c) => !texto || mismaClave(c.codigo).includes(codigo) || `${c.buque} ${c.ruta}`.toLowerCase().includes(texto));
  });
  private readonly partes = computed(() => {
    const lista = this.conBusqueda();
    return { faltan: lista.filter((c) => !c.resultado), problemas: lista.filter((c) => c.resultado && c.resultado !== 'ok'), revisados: lista.filter((c) => c.resultado) };
  });
  readonly filtros = computed(() => [
    { id: 'faltan' as const, nombre: 'Por revisar', total: this.partes().faltan.length },
    { id: 'problemas' as const, nombre: 'Con problemas', total: this.partes().problemas.length },
    { id: 'revisados' as const, nombre: 'Revisados', total: this.partes().revisados.length },
  ]);
  readonly grupos = computed(() => porViaje(this.partes()[this.filtro()]));
  readonly titulo = computed(() => {
    const n = this.revision.faltan().length;
    return this.revision.estado() !== 'listo' ? 'Contenedores' : n ? `Faltan ${n}` : 'Todo revisado';
  });
  readonly frase = computed(() => this.revision.contenedores().length ? `${this.revision.hechos()} de ${this.revision.contenedores().length} contenedores revisados` : 'De los viajes abiertos');

  constructor() {
    void this.refrescar();
  }

  refrescar(): Promise<void> {
    return this.revision.cargar();
  }

  ir(ruta: string): void {
    void this.router.navigateByUrl(ruta);
  }
}
