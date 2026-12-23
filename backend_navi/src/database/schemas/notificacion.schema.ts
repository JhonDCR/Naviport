import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type NotificacionDocument = HydratedDocument<Notificacion>;

export type TipoNotificacion =
  | 'retraso'
  | 'arribo_proximo'
  | 'evento_timeline'
  | 'incidente'
  | 'escaner'
  | 'turno'
  | 'soporte'
  | 'sistema';

@Schema({ collection: 'notificaciones', timestamps: true })
export class Notificacion {
  @Prop({ type: Types.ObjectId, ref: 'Usuario', index: true })
  usuarioId?: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['cliente', 'operador', 'gerente', 'admin'],
    index: true,
  })
  rolDestino?: string;

  @Prop({
    required: true,
    type: String,
    enum: [
      'retraso',
      'arribo_proximo',
      'evento_timeline',
      'incidente',
      'escaner',
      'turno',
      'soporte',
      'sistema',
    ],
  })
  tipo: TipoNotificacion;

  @Prop({ required: true, trim: true })
  titulo: string;

  @Prop({ required: true, trim: true })
  mensaje: string;

  @Prop({ trim: true })
  codigoContenedor?: string;

  @Prop({ trim: true })
  referenciaId?: string;

  @Prop({ default: false })
  leida: boolean;

  @Prop()
  fechaLectura?: Date;
}

export const NotificacionSchema = SchemaFactory.createForClass(Notificacion);

/** Notificación recién guardada, tal como la ve quien la despacha (p. ej. el módulo de push). */
export type NotificacionCreada = Notificacion & { _id: Types.ObjectId };
type DespachadorNotificaciones = (notificaciones: NotificacionCreada[]) => void;
let despachador: DespachadorNotificaciones | null = null;

/**
 * Engancha un despachador a cada notificación nueva (`create`/`save` e `insertMany`), sin que los servicios que
 * las crean (seguimiento, incidentes, soporte) dependan de él. Lo registra PushService al iniciar; `null` lo quita.
 * El despachador no debe lanzar: corre después de guardar y su fallo no deshace la notificación.
 */
export function registrarDespachadorNotificaciones(fn: DespachadorNotificaciones | null): void {
  despachador = fn;
}

NotificacionSchema.pre('save', function (this: NotificacionDocument) {
  this.$locals['nueva'] = this.isNew;
});
NotificacionSchema.post('save', function (doc: NotificacionDocument) {
  if (despachador && doc.$locals['nueva']) despachador([doc.toObject() as NotificacionCreada]);
});
NotificacionSchema.post('insertMany', function (docs: NotificacionDocument[]) {
  if (despachador && docs.length) despachador(docs.map((doc) => doc.toObject() as NotificacionCreada));
});
NotificacionSchema.index({ usuarioId: 1, leida: 1, createdAt: -1 });
NotificacionSchema.index({ rolDestino: 1, leida: 1, createdAt: -1 });
