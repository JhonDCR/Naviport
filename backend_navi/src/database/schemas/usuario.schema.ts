import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { RolUsuario } from '../../common/enums/rol.enum';

export type UsuarioDocument = HydratedDocument<Usuario>;

@Schema({ _id: false })
export class DetallesPerfil {
  @Prop()
  empresa?: string;

  @Prop()
  ruc?: string;

  @Prop()
  direccionLegal?: string;

  @Prop()
  telefono?: string;

  @Prop()
  turno?: string;

  @Prop()
  horarioTurno?: string;

  @Prop({ default: true })
  turnoActivo?: boolean;

  @Prop()
  idEmpleado?: string;
}

@Schema({ _id: false })
export class PreferenciasUsuario {
  @Prop({ default: true })
  notificacionesPush: boolean;

  @Prop({ default: false })
  modoOscuro: boolean;

  @Prop({ type: String, default: 'es', enum: ['es', 'en'] })
  idioma: 'es' | 'en';

  /** Administración: pedir la contraseña antes de cambiar datos. Apagado salvo que la persona lo active. */
  @Prop({ default: false })
  confirmarCambios?: boolean;
}

/** Constancia de qué versión de la privacidad y los términos aceptó y cuándo. */
@Schema({ _id: false })
export class AceptacionPoliticas {
  @Prop({ required: true })
  version: string;

  @Prop({ required: true })
  fecha: Date;
}

/** Teléfono o navegador que recibe push (FCM). El token no se devuelve en el perfil (`select: false`). */
@Schema({ _id: false })
export class DispositivoPushUsuario {
  @Prop({ required: true })
  token: string;

  @Prop({ required: true, type: String, enum: ['android', 'ios', 'web'] })
  plataforma: 'android' | 'ios' | 'web';

  @Prop({ required: true })
  registradoEn: Date;
}

@Schema({ collection: 'usuarios', timestamps: true })
export class Usuario {
  @Prop({ required: true, trim: true })
  nombre: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  correo: string;

  @Prop({ required: true })
  password_hash: string;

  @Prop({ type: String, unique: true, sparse: true, select: false })
  googleSubject?: string;

  @Prop()
  avatarUrl?: string;

  @Prop({
    required: true,
    type: String,
    enum: Object.values(RolUsuario),
    default: RolUsuario.CLIENTE,
  })
  rol: RolUsuario;

  @Prop({ type: DetallesPerfil, default: () => ({}) })
  detallesPerfil: DetallesPerfil;

  @Prop({
    type: PreferenciasUsuario,
    default: () => ({ notificacionesPush: true, modoOscuro: false, idioma: 'es' }),
  })
  preferencias: PreferenciasUsuario;

  /** Las cuentas anteriores a esta constancia y las creadas por un administrador no la tienen. */
  @Prop({ type: AceptacionPoliticas })
  politicasAceptadas?: AceptacionPoliticas;

  @Prop({ default: true })
  activo: boolean;

  @Prop({ type: [DispositivoPushUsuario], default: undefined, select: false })
  dispositivosPush?: DispositivoPushUsuario[];
}

export const UsuarioSchema = SchemaFactory.createForClass(Usuario);
UsuarioSchema.index({ 'dispositivosPush.token': 1 }, { sparse: true });
