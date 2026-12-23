import {
  registerDecorator,
  ValidatorConstraint,
  type ValidationOptions,
  type ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Contrato geográfico único del backend: GeoJSON en WGS84, siempre `[longitud, latitud]`.
 * Lo usan los DTO (entrada HTTP) y los esquemas Mongoose (última barrera antes de guardar),
 * así una coordenada invertida o fuera de rango no llega nunca a un índice 2dsphere.
 */

export type LngLat = [number, number];

/** Máximo de vértices de un anillo de polígono (geocercas dibujadas a mano). */
export const MAX_VERTICES_ANILLO = 201;

/** `true` si el valor es un par `[lng, lat]` finito y dentro de rango. */
export function esLngLat(valor: unknown): valor is LngLat {
  if (!Array.isArray(valor) || valor.length !== 2) return false;
  const [lng, lat] = valor as unknown[];
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

/** `true` si es un anillo GeoJSON válido: 4–201 pares `[lng, lat]`, cerrado y con al menos 3 vértices distintos. */
export function esAnilloCerrado(valor: unknown): valor is LngLat[] {
  if (
    !Array.isArray(valor) ||
    valor.length < 4 ||
    valor.length > MAX_VERTICES_ANILLO
  )
    return false;
  if (!valor.every(esLngLat)) return false;
  const anillo = valor as LngLat[];
  const [primero, ultimo] = [anillo[0], anillo[anillo.length - 1]];
  if (primero[0] !== ultimo[0] || primero[1] !== ultimo[1]) return false;
  const distintos = new Set(
    anillo.slice(0, -1).map(([lng, lat]) => `${lng},${lat}`),
  );
  return distintos.size >= 3;
}

/** Validador Mongoose para `GeoPoint.coordinates`. */
export const validadorLngLat = {
  validator: (valor: unknown) => esLngLat(valor),
  message:
    'Las coordenadas deben ser [longitud, latitud] en WGS84 (lng −180…180, lat −90…90).',
};

/** Validador Mongoose para `Polygon.coordinates` (solo anillo exterior). */
export const validadorPoligono = {
  validator: (valor: unknown) =>
    Array.isArray(valor) && valor.length === 1 && esAnilloCerrado(valor[0]),
  message:
    'La zona debe ser un único anillo cerrado de 4 a 201 pares [longitud, latitud].',
};

@ValidatorConstraint({ name: 'lngLat' })
class LngLatConstraint implements ValidatorConstraintInterface {
  validate(valor: unknown): boolean {
    return esLngLat(valor);
  }

  defaultMessage(): string {
    return validadorLngLat.message;
  }
}

/** Decorador de DTO: el campo es `[longitud, latitud]` WGS84. */
export function IsLngLat(opciones?: ValidationOptions): PropertyDecorator {
  return (objeto: object, propiedad: string | symbol) =>
    registerDecorator({
      target: objeto.constructor,
      propertyName: String(propiedad),
      options: opciones,
      validator: LngLatConstraint,
    });
}
