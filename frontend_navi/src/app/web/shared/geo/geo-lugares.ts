import type { GeoPunto, TipoPunto } from './geo.models';

/**
 * Imágenes de referencia de un lugar: ilustraciones SVG locales (`assets/geo/lugares/`), sin enlaces externos, para que
 * funcionen sin conexión. Las claves coinciden con `geo_puntos.imagen` en la API.
 */
export const imagenesLugar = ['puerto', 'terminal', 'canal', 'faro', 'boya', 'tormenta'] as const;
export type ImagenLugar = typeof imagenesLugar[number];

export const etiquetasImagen: Record<ImagenLugar, string> = {
  puerto: 'Puerto con grúas',
  terminal: 'Patio de contenedores',
  canal: 'Canal y esclusas',
  faro: 'Faro costero',
  boya: 'Boya de navegación',
  tormenta: 'Zona de mal tiempo',
};

/** Imagen por defecto según el tipo de punto, para los puntos que no eligieron una. */
export const imagenPorTipo: Record<TipoPunto, ImagenLugar> = { puerto: 'puerto', waypoint: 'boya', control: 'canal', alerta: 'tormenta' };

export function esImagenLugar(valor: unknown): valor is ImagenLugar {
  return typeof valor === 'string' && (imagenesLugar as readonly string[]).includes(valor);
}

export function rutaImagen(clave: ImagenLugar): string {
  return `assets/geo/lugares/${clave}.svg`;
}

export function imagenDe(punto: Pick<GeoPunto, 'tipo' | 'imagen'>): ImagenLugar {
  return punto.imagen ?? imagenPorTipo[punto.tipo];
}
