import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length, Matches } from 'class-validator';
import { plataformasPush, type PlataformaPush } from '../push.types';

/** Los tokens de FCM/APNs son base64url con `:` y `-`; se limita el tamaño para no guardar basura. */
export const PATRON_TOKEN_PUSH = /^[A-Za-z0-9:_\-.]+$/;

export class RegistrarDispositivoDto {
  @ApiProperty({ description: 'Token de registro que entrega @capacitor/push-notifications (FCM en Android)' })
  @IsString() @Length(20, 4096) @Matches(PATRON_TOKEN_PUSH, { message: 'Token de dispositivo no válido.' })
  token: string;

  @ApiProperty({ enum: plataformasPush, example: 'android' })
  @IsIn(plataformasPush)
  plataforma: PlataformaPush;
}

export class EliminarDispositivoDto {
  @ApiProperty()
  @IsString() @Length(20, 4096) @Matches(PATRON_TOKEN_PUSH, { message: 'Token de dispositivo no válido.' })
  token: string;
}
