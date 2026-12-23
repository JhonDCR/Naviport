import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { validadorLngLat } from '../../common/geo/wgs84';

export type PuertoDocument = HydratedDocument<Puerto>;

/** Punto GeoJSON en WGS84. `coordinates` es siempre `[longitud, latitud]` y se valida antes de guardar. */
@Schema({ _id: false })
export class GeoPoint {
  @Prop({ type: String, enum: ['Point'], default: 'Point' })
  type: 'Point';

  @Prop({ type: [Number], required: true, validate: validadorLngLat })
  coordinates: [number, number];
}

/** Código UN/LOCODE: 2 letras de país + 3 caracteres de lugar (ECGYE, CNSHA, USMIA). */
export const PATRON_UNLOCODE = /^[A-Z]{2}[A-Z0-9]{3}$/;

/**
 * Puerto operativo. Es la **fuente de verdad** de los puertos: los viajes lo referencian por `_id`
 * y el geovisor (`geo_puntos`, tipo `puerto`) se enlaza por `codigo` UN/LOCODE.
 */
@Schema({ collection: 'puertos', timestamps: true })
export class Puerto {
  @Prop({ required: true, trim: true })
  nombre: string;

  @Prop({ required: true, trim: true })
  pais: string;

  @Prop({ required: true, trim: true })
  ciudad: string;

  /** Opcional para no romper puertos existentes; único cuando está presente. */
  @Prop({ trim: true, uppercase: true, match: PATRON_UNLOCODE })
  codigo?: string;

  @Prop({ type: GeoPoint, required: true })
  ubicacion: GeoPoint;
}

export const PuertoSchema = SchemaFactory.createForClass(Puerto);
PuertoSchema.index({ ubicacion: '2dsphere' });
PuertoSchema.index({ codigo: 1 }, { unique: true, partialFilterExpression: { codigo: { $type: 'string' } } });
