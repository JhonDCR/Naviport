import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { validadorPoligono } from '../../common/geo/wgs84';
import { GeoPoint, PATRON_UNLOCODE } from '../../database/schemas/puerto.schema';

export const tiposPuntoGeo = ['puerto', 'waypoint', 'control', 'alerta'] as const;
export type TipoPuntoGeo = (typeof tiposPuntoGeo)[number];

/** Imágenes de referencia del lugar: ilustraciones locales del frontend (`assets/geo/lugares/{clave}.svg`), sin enlaces externos. */
export const imagenesLugar = ['puerto', 'terminal', 'canal', 'faro', 'boya', 'tormenta'] as const;
export type ImagenLugar = (typeof imagenesLugar)[number];

/** Zona poligonal dibujada en el mapa (anillo exterior cerrado, GeoJSON [lng, lat]). */
@Schema({ _id: false })
export class ZonaGeo {
  @Prop({ type: String, enum: ['Polygon'], required: true })
  type: 'Polygon';

  @Prop({ type: [[[Number]]], required: true, validate: validadorPoligono })
  coordinates: number[][][];
}
export const ZonaGeoSchema = SchemaFactory.createForClass(ZonaGeo);

export const tiposEventoGeo = [
  'punto_creado',
  'punto_actualizado',
  'punto_eliminado',
  'geocerca_entrada',
  'geocerca_salida',
  'desvio',
] as const;
export type TipoEventoGeo = (typeof tiposEventoGeo)[number];

/** Punto geográfico operativo (puerto, waypoint, punto de control o alerta marítima) con su geocerca circular. */
@Schema({ collection: 'geo_puntos', timestamps: true })
export class GeoPunto {
  @Prop({ required: true, trim: true, maxlength: 80 })
  nombre: string;

  /** Código UN/LOCODE (por ejemplo, ECGYE); opcional en waypoints y alertas. En los puertos enlaza con `puertos.codigo`. */
  @Prop({ trim: true, uppercase: true, match: PATRON_UNLOCODE })
  codigo?: string;

  @Prop({ required: true, type: String, enum: tiposPuntoGeo })
  tipo: TipoPuntoGeo;

  @Prop({ type: GeoPoint, required: true })
  ubicacion: GeoPoint;

  /** Radio de la geocerca en kilómetros; 0 = sin geocerca. */
  @Prop({ default: 0, min: 0, max: 500 })
  radioKm: number;

  @Prop({ trim: true, maxlength: 500 })
  notas?: string;

  /** Opcional: ilustración de referencia del lugar. */
  @Prop({ type: String, enum: imagenesLugar })
  imagen?: ImagenLugar;

  /** Opcional: geocerca poligonal (triángulo, pentágono o polígono libre). Si existe, sustituye al círculo de `radioKm`. */
  @Prop({ type: ZonaGeoSchema })
  zona?: ZonaGeo;

  @Prop({ required: true })
  creadoPor: string;

  @Prop()
  actualizadoPor?: string;
}
export type GeoPuntoDocument = HydratedDocument<GeoPunto>;
export const GeoPuntoSchema = SchemaFactory.createForClass(GeoPunto);
GeoPuntoSchema.index({ ubicacion: '2dsphere' });
GeoPuntoSchema.index({ tipo: 1 });
GeoPuntoSchema.index({ codigo: 1 }, { partialFilterExpression: { codigo: { $type: 'string' } } });

/** Auditoría geográfica: cambios de puntos y cruces de geocercas o desvíos detectados en el seguimiento. */
@Schema({ collection: 'geo_eventos', timestamps: { createdAt: true, updatedAt: false } })
export class GeoEvento {
  @Prop({ required: true, type: String, enum: tiposEventoGeo })
  tipo: TipoEventoGeo;

  @Prop({ trim: true, maxlength: 200 })
  detalle?: string;

  @Prop()
  puntoId?: string;

  @Prop()
  viajeId?: string;

  @Prop({ type: GeoPoint })
  ubicacion?: GeoPoint;

  @Prop({ required: true })
  usuarioId: string;

  @Prop()
  usuarioNombre?: string;
}
export type GeoEventoDocument = HydratedDocument<GeoEvento>;
export const GeoEventoSchema = SchemaFactory.createForClass(GeoEvento);
GeoEventoSchema.index({ createdAt: -1 });
