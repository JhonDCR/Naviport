import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { GeoPoint } from '../../database/schemas/puerto.schema';

/** Un año de historial: luego MongoDB borra los buckets solo (TTL de la colección de series temporales). */
export const RETENCION_HISTORIAL_SEGUNDOS = 60 * 60 * 24 * 365;

export const fuentesHistorial = ['telemetria', 'simulador'] as const;
export type FuenteHistorial = (typeof fuentesHistorial)[number];

/**
 * Historial de posiciones (GEODATABASE.md §4.4): colección de series temporales `posiciones`.
 * `viajeId` es el campo meta (los puntos de un viaje se guardan juntos) y admite el ObjectId del viaje o el
 * identificador de un viaje simulado. Redis sigue con la última posición (vigencia 15 min); esto es la estela.
 */
@Schema({
  collection: 'posiciones',
  versionKey: false,
  timeseries: { timeField: 'registradaEn', metaField: 'viajeId', granularity: 'minutes' },
  expireAfterSeconds: RETENCION_HISTORIAL_SEGUNDOS,
})
export class PosicionHistorica {
  @Prop({ required: true })
  registradaEn: Date;

  @Prop({ required: true, type: String })
  viajeId: string;

  @Prop({ type: GeoPoint, required: true })
  ubicacion: GeoPoint;

  @Prop({ min: 0, max: 360 })
  rumbo?: number;

  @Prop({ min: 0, max: 60 })
  velocidadNudos?: number;

  @Prop({ type: String, enum: fuentesHistorial, required: true })
  fuente: FuenteHistorial;
}

export type PosicionHistoricaDocument = HydratedDocument<PosicionHistorica>;
export const PosicionHistoricaSchema = SchemaFactory.createForClass(PosicionHistorica);
PosicionHistoricaSchema.index({ viajeId: 1, registradaEn: -1 });
