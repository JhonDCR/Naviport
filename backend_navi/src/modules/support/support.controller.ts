import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SupportService } from './support.service';
import {
  CreateTicketSoporteDto,
  EstadoTicketDto,
  MensajeTicketDto,
  ResponderTicketSoporteDto,
} from './dto/support.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtPayload } from '../../common/interfaces/api-response.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';

@ApiTags('Soporte Técnico y Asistencia (/soporte)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('soporte')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Crear un ticket de soporte (Contactar Agente, Contactar Supervisor o Reportar fallo de la App)',
  })
  @ApiResponse({ status: 201, description: 'Ticket de soporte registrado' })
  async crearTicket(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateTicketSoporteDto,
  ) {
    const data = await this.supportService.crearTicket(user, dto);
    return {
      message: 'Ticket de soporte enviado correctamente',
      data,
    };
  }

  @Get('mis-tickets')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Listar los tickets de soporte enviados por el usuario autenticado',
  })
  @ApiResponse({ status: 200, description: 'Tickets del usuario obtenidos' })
  async obtenerMisTickets(@CurrentUser() user: JwtPayload) {
    const data = await this.supportService.obtenerMisTickets(user);
    return {
      message: 'Mis tickets obtenidos correctamente',
      data,
    };
  }

  @Get()
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: ['abierto', 'en_proceso', 'resuelto', 'cerrado'],
  })
  @ApiQuery({
    name: 'tipo',
    required: false,
    enum: ['agente_aduanas', 'supervisor', 'fallo_app', 'consulta_general'],
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Página opcional (1..N). Si se omite junto con limit, retorna el arreglo plano por retrocompatibilidad.',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Límite por página opcional (1..100).',
  })
  @ApiOperation({
    summary: 'Listar todos los tickets de soporte con paginación opcional (Gerente/Admin)',
  })
  @ApiResponse({ status: 200, description: 'Tickets obtenidos correctamente' })
  async listarTickets(
    @Query('estado') estado?: string,
    @Query('tipo') tipo?: string,
    @Query('page') pageRaw?: string,
    @Query('limit') limitRaw?: string,
  ) {
    const parsePositiveInt = (val?: string): number | undefined => {
      if (val === undefined || val === '') return undefined;
      const parsed = Number(val);
      return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : undefined;
    };

    const page = parsePositiveInt(pageRaw);
    const limit = parsePositiveInt(limitRaw);

    const data = await this.supportService.listarTickets({
      estado,
      tipo,
      page,
      limit,
    });
    return {
      message: 'Tickets de soporte obtenidos correctamente',
      data,
    };
  }

  @Get(':id')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Conversación de un ticket: la propia o cualquiera (Gerente/Admin)',
  })
  @ApiResponse({ status: 404, description: 'Ticket de soporte no encontrado' })
  async obtenerTicket(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.supportService.obtenerTicket(id, user);
    return { message: 'Ticket de soporte obtenido correctamente', data };
  }

  @Post(':id/mensajes')
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Escribir en el chat de un ticket (avisa a la otra parte)',
  })
  @ApiResponse({ status: 404, description: 'Ticket de soporte no encontrado' })
  @ApiResponse({ status: 409, description: 'El ticket está cerrado' })
  async escribirMensaje(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: MensajeTicketDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.supportService.escribirMensaje(id, dto.texto, user);
    return { message: 'Mensaje enviado', data };
  }

  @Patch(':id/estado')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Cambiar el estado de un ticket sin escribir' })
  @ApiResponse({ status: 404, description: 'Ticket de soporte no encontrado' })
  async cambiarEstado(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: EstadoTicketDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.supportService.cambiarEstado(id, dto.estado, user);
    return { message: 'Estado actualizado', data };
  }

  @Patch(':id/responder')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Responder y actualizar el estado de un ticket de soporte (notifica automáticamente al solicitante)',
  })
  @ApiResponse({ status: 200, description: 'Ticket respondido correctamente' })
  @ApiResponse({ status: 400, description: 'Identificador inválido' })
  @ApiResponse({ status: 404, description: 'Ticket de soporte no encontrado' })
  async responderTicket(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ResponderTicketSoporteDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.supportService.responderTicket(id, dto, user);
    return {
      message: 'Respuesta registrada y usuario notificado',
      data,
    };
  }
}
