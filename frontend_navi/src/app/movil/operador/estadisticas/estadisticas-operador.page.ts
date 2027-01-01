import { Component, computed, inject, signal } from '@angular/core';
import { NaviportApiError, NaviportApiService } from '../../../core/naviport-api.service';
import { FilaInspeccionComponent, HojaInspeccionComponent, type InspeccionVista, nombreResultado } from '../piezas/inspeccion.component';
import { IonSearchbar } from '@ionic/angular';
import { compartirTexto } from '../../compartir';
import { fechaCorta } from '../../../shared/fecha-corta.pipe';
import { fechaBreve, miles } from '../../llegada';
import { mismaClave, resumenDeTurno } from '../revision/revision';
import { barrasPorDia, barrasPorHora, porcentaje } from '../panel-operador';
import { Refrescable } from '../../refresco-de-pagina';

interface ScanStatistic {
  id: string;
  code: string;
  vessel: string;
  timestamp: string;
  time: string;
  result: 'OK' | 'Sello' | 'Avería';
  detail: string;
  confidence: number;
  image: string | null;
}

@Component({
  selector: 'app-estadisticas-operador',
  templateUrl: './estadisticas-operador.page.html',
  styleUrls: ['./estadisticas-operador.page.scss'],
  imports: [IonSearchbar, FilaInspeccionComponent, HojaInspeccionComponent],
})
export class EstadisticasOperadorPage implements Refrescable {
  /** Deslizar hacia abajo en el shell recarga esta pantalla. */
  refrescar(): Promise<void> {
    return this.loadStatistics();
  }

  private readonly api = inject(NaviportApiService);

  readonly selectedFilter = signal<'todos' | 'ok' | 'sello' | 'averia'>('todos');
  readonly period = signal<'Hoy' | 'Semana'>('Hoy');
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly scans = signal<ScanStatistic[]>([]);
  readonly todaySummary = signal({
    total: 0,
    successful: 0,
    seals: 0,
    damage: 0,
  });

  readonly periodScans = computed(() => {
    const now = new Date();
    const start = new Date(now);
    if (this.period() === 'Hoy') start.setHours(0, 0, 0, 0);
    else {
      // Siete días de calendario con hoy, los mismos que dibuja la gráfica.
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
    }
    return this.scans().filter((scan) => {
      const timestamp = new Date(scan.timestamp);
      return !Number.isNaN(timestamp.getTime()) && timestamp >= start;
    });
  });

  readonly summary = computed(() => {
    const counts = this.period() === 'Hoy'
      ? this.todaySummary()
      : {
          total: this.periodScans().length,
          successful: this.periodScans().filter((scan) => scan.result === 'OK').length,
          seals: this.periodScans().filter((scan) => scan.result === 'Sello').length,
          damage: this.periodScans().filter((scan) => scan.result === 'Avería').length,
        };
    const issues = counts.seals + counts.damage;
    return {
      total: counts.total,
      successful: counts.successful,
      issues,
      seals: counts.seals,
      damage: counts.damage,
      /** Parte exitosa del total (0..1); sin escaneos no hay tasa. */
      okShare: counts.total ? counts.successful / counts.total : null,
    };
  });

  /** Inspección abierta en su hoja. */
  readonly selectedScan = signal<InspeccionVista | null>(null);

  readonly miles = miles;
  readonly porcentaje = porcentaje;
  /** Las barras entran con movimiento solo la primera vez que se abre el panel. */
  private static visto = false;
  readonly estreno = !EstadisticasOperadorPage.visto;

  /** Por hora en «Hoy» y por día en «7 días». */
  readonly barras = computed(() => {
    const fechas = this.periodScans().map((scan) => Date.parse(scan.timestamp));
    return this.period() === 'Hoy' ? barrasPorHora(fechas) : barrasPorDia(fechas);
  });
  /** Barra tocada: limita la lista a ese día u hora. */
  readonly barraElegida = signal<string | null>(null);
  /** La barra en azul: la elegida o, sin elegir, la de ahora. */
  readonly foco = computed(() => this.barraElegida() ?? this.barras().find(({ actual }) => actual)?.clave ?? null);
  private readonly barraActiva = computed(() => this.barras().find(({ clave }) => clave === this.barraElegida()) ?? null);
  readonly tituloBarra = computed(() => {
    const barra = this.barraActiva();
    return barra ? `${this.period() === 'Hoy' ? ' ' : ', '}${barra.detalle}` : '';
  });

  /** El servidor entrega 100 registros como máximo: si no alcanzan a cubrir el periodo, se avisa. */
  readonly recortado = computed(() => this.scans().length >= 100 && this.periodScans().length === this.scans().length);

  readonly busqueda = signal('');
  readonly copiado = signal(false);

  private readonly barScans = computed(() => {
    const barra = this.barraActiva();
    const texto = this.busqueda().trim();
    const scans = barra
      ? this.periodScans().filter(({ timestamp }) => Date.parse(timestamp) >= barra.desde && Date.parse(timestamp) < barra.hasta)
      : this.periodScans();
    return texto ? scans.filter(({ code, vessel }) => mismaClave(code).includes(mismaClave(texto)) || vessel.toLowerCase().includes(texto.toLowerCase())) : scans;
  });

  readonly filtros = computed(() => {
    const scans = this.barScans();
    const contar = (result: ScanStatistic['result']) => scans.filter((scan) => scan.result === result).length;
    return [
      { id: 'todos', nombre: 'Todos', total: scans.length },
      { id: 'ok', nombre: 'Correctos', total: contar('OK') },
      { id: 'sello', nombre: 'Sellos', total: contar('Sello') },
      { id: 'averia', nombre: 'Averías', total: contar('Avería') },
    ] as const;
  });

  readonly filteredScans = computed(() => {
    const filter = this.selectedFilter();
    return this.barScans().filter((scan) => {
      if (filter === 'todos') return true;
      if (filter === 'ok') return scan.result === 'OK';
      if (filter === 'sello') return scan.result === 'Sello';
      return scan.result === 'Avería';
    });
  });

  constructor() {
    EstadisticasOperadorPage.visto = true;
    void this.loadStatistics();
  }

  async loadStatistics(): Promise<void> {
    this.loading.set(true);
    try {
      const [summary, history] = await Promise.all([
        this.api.get<{
          escaneosHoy?: number;
          exitososHoy?: number;
          sellosHoy?: number;
          averiasHoy?: number;
        }>('/escaner/resumen-operador'),
        this.api.get<Array<{
          id: string;
          codigoLeido?: string;
          buqueNombre?: string;
          observaciones?: string | null;
          confianza?: number;
          estadoSello?: string;
          estadoVerificacion?: string;
          fecha: string | Date;
          rutaArchivo?: string;
          tiempoRelativo?: string;
        }>>('/escaner/historial?soloMios=true&limit=100'),
      ]);
      const scans = history.map((scan) => {
        const status = `${scan.estadoSello ?? scan.estadoVerificacion ?? ''}`.toLowerCase();
        return {
          id: scan.id,
          code: scan.codigoLeido?.startsWith('#') ? scan.codigoLeido : `#${scan.codigoLeido ?? 'N/D'}`,
          vessel: scan.buqueNombre ?? 'Buque asignado',
          timestamp: String(scan.fecha),
          time: scan.tiempoRelativo ?? new Date(scan.fecha).toLocaleString('es-EC'),
          result: status.includes('aver') ? 'Avería' as const : status.includes('sello') ? 'Sello' as const : 'OK' as const,
          detail: scan.observaciones || 'Verificación manual registrada',
          confidence: scan.confianza ?? 0,
          image: this.api.getMediaUrl(scan.rutaArchivo),
        };
      });
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const todayScans = scans.filter((scan) => {
        const timestamp = new Date(scan.timestamp);
        return !Number.isNaN(timestamp.getTime()) && timestamp >= startOfToday;
      });
      const countOrFallback = (count: number | undefined, fallback: number): number =>
        typeof count === 'number' && Number.isFinite(count) ? count : fallback;
      this.todaySummary.set({
        total: countOrFallback(summary.escaneosHoy, todayScans.length),
        successful: countOrFallback(
          summary.exitososHoy,
          todayScans.filter((scan) => scan.result === 'OK').length,
        ),
        seals: countOrFallback(
          summary.sellosHoy,
          todayScans.filter((scan) => scan.result === 'Sello').length,
        ),
        damage: countOrFallback(
          summary.averiasHoy,
          todayScans.filter((scan) => scan.result === 'Avería').length,
        ),
      });
      this.scans.set(scans);
      this.errorMessage.set(null);
    } catch (error) {
      this.errorMessage.set(
        error instanceof NaviportApiError && error.status === 401
          ? 'Tu sesión caducó. Inicia sesión para ver las estadísticas.'
          : error instanceof Error
            ? error.message
            : 'Revisa la conexión y vuelve a intentarlo.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  vista(scan: ScanStatistic): InspeccionVista {
    return { id: scan.id, codigo: scan.code, resultado: scan.result, cuando: scan.time, detalle: scan.detail, confianza: scan.confidence, imagen: scan.image, buque: scan.vessel };
  }

  async compartir(): Promise<void> {
    const resultado = await compartirTexto('Mis inspecciones', resumenDeTurno({
      nombre: this.api.getMobileUser()?.nombre?.trim() || 'Operador',
      fecha: this.period() === 'Hoy' ? fechaBreve(fechaCorta(new Date())) : 'últimos 7 días',
      revisados: this.summary().total,
      problemas: this.periodScans().filter(({ result }) => result !== 'OK').map(({ code, result }) => ({ codigo: code, resultado: nombreResultado(result) })),
    }));
    if (resultado !== 'copiado') return;
    this.copiado.set(true);
    setTimeout(() => this.copiado.set(false), 2000);
  }

  setFilter(filter: 'todos' | 'ok' | 'sello' | 'averia'): void {
    this.selectedFilter.set(filter);
  }

  setPeriod(period: 'Hoy' | 'Semana'): void {
    this.period.set(period);
    this.barraElegida.set(null);
  }

  /** Tocar la barra ya elegida vuelve a mostrar todo el periodo. */
  elegirBarra(clave: string | null): void {
    this.barraElegida.update((actual) => (actual === clave ? null : clave));
  }

  onScanPhotoError(scanId: string): void {
    this.scans.update((items) =>
      items.map((item) => item.id === scanId ? { ...item, image: null } : item),
    );
    this.selectedScan.update((scan) => (scan?.id === scanId ? { ...scan, imagen: null } : scan));
  }
}
