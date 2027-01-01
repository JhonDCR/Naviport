/**
 * Reglas de los formularios del Cliente, iguales en la web y en la app móvil y alineadas con los DTO del backend
 * (`quotes.dto.ts`, `support.dto.ts`). Cada función devuelve un mensaje por campo para mostrarlo debajo de él.
 */

// ── Solicitud de cotización ─────────────────────────────────────────────────────────────────────────

export const CATEGORIAS_MERCANCIA = [
  { value: 'alimentos', label: 'Alimentos y bebidas' },
  { value: 'textiles', label: 'Textiles y confecciones' },
  { value: 'maquinaria', label: 'Maquinaria y repuestos' },
  { value: 'electronica', label: 'Electrónica' },
  { value: 'materias_primas', label: 'Materias primas' },
  { value: 'otros', label: 'Otros productos' },
] as const;

export type CategoriaMercancia = (typeof CATEGORIAS_MERCANCIA)[number]['value'];

export interface SolicitudCotizacion {
  origen: string;
  destino: string;
  cantidad: number | string;
  categoria: CategoriaMercancia;
  productos: string;
  peso: number | string | null;
  indicaciones: string;
}

export type CampoSolicitud = 'origen' | 'destino' | 'cantidad' | 'productos' | 'peso';
export type ErroresSolicitud = Partial<Record<CampoSolicitud, string>>;

/** Orden de los campos en pantalla: el primero con error recibe el foco al enviar. */
export const CAMPOS_SOLICITUD: readonly CampoSolicitud[] = ['origen', 'destino', 'cantidad', 'peso', 'productos'];

const pesoMaximo = 100_000;

function numero(valor: number | string | null): number {
  return valor === null || String(valor).trim() === '' ? Number.NaN : Number(valor);
}

export function erroresSolicitud(solicitud: SolicitudCotizacion): ErroresSolicitud {
  const errores: ErroresSolicitud = {};
  const origen = solicitud.origen.trim();
  const destino = solicitud.destino.trim();
  if (origen.length < 2) errores.origen = 'Escribe el puerto de origen.';
  if (destino.length < 2) errores.destino = 'Escribe el puerto de destino.';
  else if (origen.toLocaleLowerCase('es') === destino.toLocaleLowerCase('es')) {
    errores.destino = 'El destino debe ser distinto del origen.';
  }
  const cantidad = numero(solicitud.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) errores.cantidad = 'Entre 1 y 500 contenedores.';
  const peso = numero(solicitud.peso);
  if (!Number.isFinite(peso) || peso <= 0) errores.peso = 'Indica el peso total en toneladas.';
  else if (peso > pesoMaximo) errores.peso = 'El máximo es 100 000 t.';
  if (solicitud.productos.trim().length < 3) errores.productos = 'Cuéntanos qué vas a transportar.';
  return errores;
}

/** Texto que llega a Administración en `detalle` (máximo 600 caracteres, como el DTO). */
export function detalleSolicitud(solicitud: SolicitudCotizacion): string {
  const categoria = CATEGORIAS_MERCANCIA.find((item) => item.value === solicitud.categoria)?.label ?? 'Otros productos';
  const indicaciones = solicitud.indicaciones.trim();
  return [
    `Mercancía: ${categoria}`,
    `Productos: ${solicitud.productos.trim()}`,
    `Peso total estimado: ${numero(solicitud.peso)} t`,
    indicaciones ? `Manejo e indicaciones: ${indicaciones}` : '',
  ].filter(Boolean).join(' · ').slice(0, 600);
}

// ── Consulta de soporte ─────────────────────────────────────────────────────────────────────────────

export const TIPOS_CONSULTA = [
  { value: 'supervisor', label: 'Mi envío' },
  { value: 'agente_aduanas', label: 'Aduana' },
  { value: 'fallo_app', label: 'La app' },
  { value: 'consulta_general', label: 'Otra consulta' },
] as const;
export type TipoConsulta = (typeof TIPOS_CONSULTA)[number]['value'];

export const PRIORIDADES_CONSULTA = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' },
] as const;
export type PrioridadConsulta = (typeof PRIORIDADES_CONSULTA)[number]['value'];

export type ErroresConsulta = Partial<Record<'asunto' | 'mensaje', string>>;

export function erroresConsulta(consulta: { asunto: string; mensaje: string }): ErroresConsulta {
  const errores: ErroresConsulta = {};
  if (consulta.asunto.trim().length < 4) errores.asunto = 'Escribe un asunto de al menos 4 caracteres.';
  if (consulta.mensaje.trim().length < 10) errores.mensaje = 'Describe tu consulta con al menos 10 caracteres.';
  return errores;
}

// ── RUC (Ecuador) ───────────────────────────────────────────────────────────────────────────────────

/** El RUC es opcional, pero si se escribe debe tener 13 dígitos. Devuelve el mensaje o `''`. */
export function errorRuc(valor: string): string {
  const ruc = valor.trim();
  return !ruc || /^\d{13}$/.test(ruc) ? '' : 'El RUC tiene 13 dígitos, sin espacios ni guiones.';
}
