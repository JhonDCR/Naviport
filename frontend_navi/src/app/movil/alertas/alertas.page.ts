import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonIcon, IonToast } from '@ionic/angular';
import { NaviportApiService } from '../../core/naviport-api.service';
import { PortadaComponent } from '../../shared/components/portada/portada.component';
import { alertasPorDia, destinoDeAlerta, destinoParaOperador, leerAlertas, TEMAS } from '../cliente/alertas';
import { AlertaCliente, TemaAlerta } from '../mobile.models';
import { Refrescable } from '../refresco-de-pagina';

/** Alertas de Cliente y Operador: una pantalla con su «Volver», no una hoja que sube. */
@Component({
  selector: 'app-alertas',
  templateUrl: './alertas.page.html',
  styleUrl: './alertas.page.scss',
  imports: [IonIcon, IonToast, PortadaComponent],
})
export class AlertasPage implements Refrescable {
  private readonly api = inject(NaviportApiService);
  private readonly router = inject(Router);
  private readonly rol: 'cliente' | 'operador' = inject(ActivatedRoute).snapshot.data['rol'] ?? 'cliente';

  readonly foto = this.rol === 'cliente' ? 'camiones' : 'terminal';
  readonly alertas = signal<AlertaCliente[]>([]);
  readonly loading = signal(true);
  readonly fallo = signal(false);
  readonly toast = signal<string | null>(null);
  /** Fila de alertas repetidas que está desplegada. */
  readonly abierta = signal<string | null>(null);
  readonly temas = TEMAS;
  readonly tema = signal<TemaAlerta | null>(null);
  /** Filtros con lo que hay; con un solo tema no hacen falta. */
  readonly filtros = computed(() => {
    const filtros = (Object.keys(TEMAS) as TemaAlerta[]).flatMap((tema) => {
      const total = this.alertas().filter((alerta) => alerta.tema === tema).length;
      return total ? [{ tema, nombre: TEMAS[tema].nombre, total }] : [];
    });
    return filtros.length > 1 ? filtros : [];
  });
  readonly dias = computed(() => alertasPorDia(this.alertas().filter(({ tema }) => !this.tema() || tema === this.tema())));
  readonly sinLeer = computed(() => this.alertas().filter(({ unread }) => unread).length);
  readonly titulo = computed(() => {
    const n = this.sinLeer();
    return n ? `${n} ${n === 1 ? 'nueva' : 'nuevas'}` : this.loading() || this.fallo() ? 'Alertas' : 'Todo al día';
  });
  readonly frase = computed(() => {
    if (this.loading() && !this.alertas().length) return 'Buscando novedades…';
    if (this.fallo()) return 'No pudimos actualizarlas';
    return this.alertas().length ? (this.rol === 'cliente' ? 'Retrasos, llegadas y respuestas' : 'Tu turno, contenedores y respuestas') : 'No tienes alertas por ahora';
  });

  constructor() {
    void this.refrescar();
  }

  async refrescar(): Promise<void> {
    this.loading.set(true);
    try {
      this.alertas.set(leerAlertas(await this.api.get<unknown[]>('/cargas/notificaciones')));
      this.fallo.set(false);
    } catch {
      this.fallo.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  volver(): void {
    void this.router.navigateByUrl(`/${this.rol}/inicio`);
  }

  destino(alerta: AlertaCliente): string | null {
    return this.rol === 'cliente' ? destinoDeAlerta(alerta) : destinoParaOperador(alerta);
  }

  /** Abre aquello de lo que habla la alerta; tocarla también la da por leída. */
  async abrir(alerta: AlertaCliente): Promise<void> {
    const destino = this.destino(alerta);
    if (destino) {
      void this.leer(alerta);
      await this.router.navigateByUrl(destino, { state: { returnUrl: this.router.url } });
    } else {
      await this.leer(alerta);
    }
  }

  async leer(alerta: AlertaCliente): Promise<void> {
    if (!alerta.unread) return;
    await this.marcar(({ id }) => id === alerta.id, `/cargas/notificaciones/${encodeURIComponent(alerta.id)}/leer`);
  }

  leerTodas(): Promise<void> {
    return this.marcar(() => true, '/cargas/notificaciones/leer-todas');
  }

  /** Se marca al instante; si el servidor falla, vuelve a como estaba y se avisa. */
  private async marcar(cuales: (alerta: AlertaCliente) => boolean, ruta: string): Promise<void> {
    const antes = this.alertas();
    this.alertas.update((lista) => lista.map((item) => (cuales(item) ? { ...item, unread: false } : item)));
    try {
      await this.api.patch(ruta, {});
    } catch {
      this.alertas.set(antes);
      this.toast.set('No se pudo marcar como leída. Inténtalo otra vez.');
    }
  }
}
