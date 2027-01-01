import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { validadorLngLat } from '../../common/geo/wgs84';

export type ViajeDocument = HydratedDocument<Viaje>;

export type EstadoViaje = 'programado' | 'en_ruta' | 'finalizado' | 'retrasado';

@Schema({ _id: false })
export class FechasViaje {
  @Prop({ required: true })
  salida: Date;

  @Prop({ required: true })
  llegadaEstimada: Date;

  @Prop()
  llegadaReal?: Date;
}

@Schema({ _id: false })
export class ResumenCargaViaje {
  @Prop({ default: 0 })
  contenedores: number;

  @Prop({ default: 0 })
  toneladas: number;
}

@Schema({ _id: false })
export class FinanzasViaje {
  @Prop({ default: 0, min: 0 })
  ingresosEstimadosUSD: number;

  @Prop({ default: 0, min: 0 })
  costoOperativoUSD: number;
}

export const fuentesPosicion = ['inicial', 'manual', 'telemetria', 'simulador'] as const;
export type FuentePosicion = (typeof fuentesPosicion)[number];

/**
 * Última posición conocida del viaje: un GeoJSON Point WGS84 (`[lng, lat]`) más metadatos opcionales.
 * Los metadatos son opcionales para que los viajes antiguos sigan siendo válidos y el frontend,
 * que solo lee `type` y `coordinates`, no cambie.
 */
@Schema({ _id: false })
export class PosicionViaje {
  @Prop({ type: String, enum: ['Point'], default: 'Point' })
  type: 'Point';

  @Prop({ type: [Number], required: true, validate: validadorLngLat })
  coordinates: [number, number];

  /** Momento en que se tomó la posición (no cuándo se guardó). */
  @Prop()
  timestamp?: Date;

  /** Rumbo en grados verdaderos, 0–360. */
  @Prop({ min: 0, max: 360 })
  rumbo?: number;

  /** Velocidad sobre el fondo, en nudos. */
  @Prop({ min: 0, max: 60 })
  velocidad?: number;

  @Prop({ type: String, enum: fuentesPosicion })
  fuente?: FuentePosicion;
}

@Schema({ collection: 'viajes', timestamps: true })
export class Viaje {
  @Prop({ required: true, unique: true, trim: true, index: true })
  codigo: string;

  @Prop({ type: Types.ObjectId, ref: 'Buque', required: true })
  buqueId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Puerto', required: true })
  origenId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Puerto', required: true })
  destinoId: Types.ObjectId;

  @Prop({ type: FechasViaje, required: true })
  fechas: FechasViaje;

  @Prop({
    required: true,
    type: String,
    enum: ['programado', 'en_ruta', 'finalizado', 'retrasado'],
    default: 'programado',
  })
  estado: EstadoViaje;

  @Prop({ type: PosicionViaje, required: true })
  ultimaPosicion: PosicionViaje;

  @Prop({ default: 0, min: 0 })
  velocidadNudos: number;

  @Prop({ trim: true })
  capitanAsignado?: string;

  @Prop({
    type: ResumenCargaViaje,
    default: () => ({ contenedores: 0, toneladas: 0 }),
  })
  resumenCarga: ResumenCargaViaje;

  @Prop({
    type: FinanzasViaje,
    default: () => ({ ingresosEstimadosUSD: 0, costoOperativoUSD: 0 }),
  })
  finanzas: FinanzasViaje;
}

export const ViajeSchema = SchemaFactory.createForClass(Viaje);
ViajeSchema.index({ estado: 1, 'fechas.salida': -1 });
/** Consultas por cercanía o por zona sobre la última posición ($near, $geoWithin). */
ViajeSchema.index({ ultimaPosicion: '2dsphere' });
