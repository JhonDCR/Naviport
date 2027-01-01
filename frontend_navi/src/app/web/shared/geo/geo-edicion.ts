import { computed, inject, Injectable, signal } from '@angular/core';
import { ApiError } from '../api/session-api';
import { GeoAvisos } from './geo-avisos';
import { GeoCapaPuntos } from './geo-capa-puntos';
import { centroDe, medidasZona, normalizarAnillo } from './geo-dibujo';
import { GeoEstado } from './geo-estado';
import { imagenDe, type ImagenLugar } from './geo-lugares';
import { envolver } from './geo-math';
import { GeoRegistro } from './geo-registro';
import type { ZonaTrazada } from './geo-trazo';
import type { BorradorPunto, GeoPunto, TipoPunto } from './geo.models';
import { GeoService } from './geo.service';

const maxRadioKm = 500;
const redondear = (grados: number): number => Number(grados.toFixed(5));

/** Problema del formulario, listo para mostrarlo; vacío si se puede guardar. */
export function validarPunto(borrador: BorradorPunto): string {
  if (borrador.nombre.trim().length < 2) return 'Escribe un nombre de al menos 2 caracteres.';
  if (borrador.codigo.trim() && !/^[A-Z]{2}[A-Z0-9]{3}$/u.test(borrador.codigo.trim().toUpperCase())) return 'El código UN/LOCODE tiene 5 caracteres: país (2 letras) y lugar (3), p. ej. ECGYE.';
  if (!Number.isFinite(borrador.lat) || borrador.lat < -90 || borrador.lat > 90) return 'La latitud debe estar entre -90 y 90.';
  if (!Number.isFinite(borrador.lng) || borrador.lng < -180 || borrador.lng > 180) return 'La longitud debe estar entre -180 y 180.';
  if (!Number.isFinite(borrador.radioKm) || borrador.radioKm < 0 || borrador.radioKm > maxRadioKm) return 'El radio va de 0 a 500 km.';
  return '';
}

/** Alta, edición y baja de zonas. */
@Injectable()
export class GeoEdicion {
  private readonly geo = inject(GeoService);
  private readonly estado = inject(GeoEstado);
  private readonly capa = inject(GeoCapaPuntos);
  private readonly registro = inject(GeoRegistro);
  private readonly avisos = inject(GeoAvisos);
  readonly borrador = this.estado.borrador;
  readonly guardando = signal(false);
  readonly error = signal('');
  /** Imagen elegida en el formulario o, si no hay, la del tipo de punto. */
  readonly imagen = computed<ImagenLugar>(() => {
    const borrador = this.borrador();
    return borrador ? imagenDe(borrador) : 'puerto';
  });
  readonly zona = computed(() => {
    const zona = this.borrador()?.zona;
    return zona ? medidasZona(zona) : '';
  });

  /** Empieza una zona con la figura trazada en el mapa; devuelve el problema si no sirve. */
  nueva(trazada: ZonaTrazada): string {
    const permitidos = this.estado.tiposPermitidos();
    const tipo: TipoPunto = permitidos.includes('alerta') ? 'alerta' : permitidos[0];
    const comunes = { nombre: '', codigo: '', tipo, notas: '', imagen: null };
    if ('anillo' in trazada) {
      const zona = normalizarAnillo(trazada.anillo);
      if (!zona) return 'El contorno cruza el borde del mapa (180°). Dibújalo a un solo lado.';
      const [lng, lat] = centroDe(zona);
      this.empezar({ ...comunes, lat: redondear(lat), lng: redondear(lng), radioKm: 0, zona });
      return '';
    }
    const { centro: [lng, lat], radioKm } = trazada;
    this.empezar({ ...comunes, lat: redondear(lat), lng: redondear(envolver(lng)), radioKm: Math.min(maxRadioKm, radioKm || 50), zona: null });
    return '';
  }

  private empezar(datos: BorradorPunto): void {
    this.estado.seleccion.set(null);
    this.error.set('');
    this.borrador.set({ id: null, ...datos });
    this.capa.dibujarBorrador();
  }

  /** Abre el formulario con un punto existente; si el rol no puede editarlo, queda solo el detalle. */
  editar(punto: GeoPunto): void {
    this.error.set('');
    this.borrador.set(this.estado.puedeEditar(punto)
      ? {
        id: punto.id, nombre: punto.nombre, codigo: punto.codigo ?? '', tipo: punto.tipo, lat: punto.lat, lng: punto.lng, radioKm: punto.radioKm,
        notas: punto.notas ?? '', imagen: punto.imagen ?? null, zona: punto.zona ?? null,
      }
      : null);
  }

  cambiar<K extends keyof BorradorPunto>(campo: K, valor: BorradorPunto[K]): void {
    this.borrador.update(actual => actual && { ...actual, [campo]: valor });
    const borrador = this.borrador();
    if (!borrador) return;
    if (borrador.id && (campo === 'lat' || campo === 'lng')) this.capa.colocar(borrador.id, borrador);
    this.capa.dibujarBorrador();
  }

  cancelar(): void {
    const id = this.borrador()?.id;
    const original = id ? this.estado.punto(id) : undefined;
    if (original) this.capa.colocar(original.id, original);
    this.borrador.set(null);
    this.error.set('');
    this.capa.dibujarBorrador();
  }

  /** `alGuardar` recibe el punto ya guardado, antes de volver a leer los eventos. */
  async guardar(alGuardar: (id: string) => void): Promise<void> {
    const borrador = this.borrador();
    if (!borrador || this.guardando()) return;
    const problema = validarPunto(borrador);
    this.error.set(problema);
    if (problema) return;
    this.guardando.set(true);
    try {
      const { id, ...datos } = borrador;
      const existente = id ? this.estado.punto(id) : undefined;
      const punto = existente ? await this.geo.actualizarPunto(existente, datos) : await this.geo.crearPunto(datos);
      this.estado.puntos.update(lista => existente ? lista.map(item => item.id === existente.id ? punto : item) : [...lista, punto]);
      this.avisos.avisar(existente ? 'Zona actualizada' : 'Zona creada', punto.nombre, 'info');
      this.capa.quitarBorrador();
      this.borrador.set(null);
      alGuardar(punto.id);
      void this.registro.refrescar();
    } catch (error) {
      this.error.set(error instanceof ApiError ? error.message : 'No pudimos guardar la zona. Revisa la conexión y vuelve a intentarlo.');
    } finally {
      this.guardando.set(false);
    }
  }

  async eliminar(punto: GeoPunto): Promise<void> {
    try {
      await this.geo.eliminarPunto(punto);
      this.estado.puntos.update(lista => lista.filter(item => item.id !== punto.id));
      this.borrador.set(null);
      this.estado.seleccion.set(null);
      this.capa.dibujar();
      this.avisos.avisar('Zona eliminada', punto.nombre, 'info');
      void this.registro.refrescar();
    } catch (error) {
      this.error.set(error instanceof ApiError ? error.message : 'No pudimos eliminar la zona. Vuelve a intentarlo en unos segundos.');
    }
  }

  /** Al soltar un marcador arrastrado: guarda la posición o, si falla, lo devuelve a la anterior. */
  async mover(id: string, { lng, lat }: { lng: number; lat: number }): Promise<void> {
    const punto = this.estado.punto(id);
    if (!punto) return;
    const coords = { lat: redondear(lat), lng: redondear(envolver(lng)) };
    try {
      const actualizado = await this.geo.actualizarPunto(punto, coords);
      this.estado.puntos.update(lista => lista.map(item => item.id === id ? actualizado : item));
      this.borrador.update(actual => actual?.id === id ? { ...actual, ...coords } : actual);
      this.capa.dibujar();
      this.avisos.avisar('Zona movida', punto.nombre, 'info');
      void this.registro.refrescar();
    } catch (error) {
      this.capa.colocar(id, punto);
      this.avisos.avisar('La zona volvió a su lugar', error instanceof ApiError ? error.message : 'No pudimos guardar el cambio. Arrástralo de nuevo.', 'alerta');
    }
  }
}
