import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { EliminarDispositivoDto, RegistrarDispositivoDto } from './dto/push.dto';
import { PushService } from './push.service';

@ApiTags('Notificaciones push (/notificaciones-push)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notificaciones-push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Get('estado')
  @ApiOperation({ summary: 'Proveedor de push, preferencia del usuario y dispositivos registrados (sin tokens)' })
  @ApiResponse({ status: 200, description: 'Estado de push obtenido' })
  async estado(@CurrentUser() user: JwtPayload) {
    return { message: 'Estado de notificaciones push obtenido', data: await this.push.estado(user.sub) };
  }

  @Post('dispositivos')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar el token push de este dispositivo en la cuenta (lo entrega la app al iniciar sesión)' })
  @ApiResponse({ status: 201, description: 'Dispositivo registrado' })
  @ApiResponse({ status: 400, description: 'Token o plataforma no válidos' })
  async registrar(@CurrentUser() user: JwtPayload, @Body() dto: RegistrarDispositivoDto) {
    return { message: 'Dispositivo registrado para notificaciones push', data: await this.push.registrarDispositivo(user.sub, dto) };
  }

  @Delete('dispositivos')
  @ApiOperation({ summary: 'Dar de baja el token de este dispositivo (al cerrar sesión en el teléfono)' })
  @ApiResponse({ status: 200, description: 'Dispositivo dado de baja' })
  async eliminar(@CurrentUser() user: JwtPayload, @Body() dto: EliminarDispositivoDto) {
    return { message: 'Dispositivo dado de baja', data: await this.push.eliminarDispositivo(user.sub, dto.token) };
  }
}
