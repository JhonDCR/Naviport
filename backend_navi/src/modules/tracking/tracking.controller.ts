import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { TrackingService } from './tracking.service';
import {
  AddEventoTimelineDto,
  CreateCargaDto,
  CreateViajeDto,
  UpdateCargaDto,
  UpdateEstadoViajeDto,
  UpdateEventoTimelineDto,
  UpdateViajeDto,
} from './dto/tracking.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { DatosPorRolInterceptor } from '../../common/interceptors/datos-por-rol.interceptor';
import { JwtPayload } from '../../common/interfaces/api-response.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';

@ApiTags('Cargas y Seguimiento (/cargas y /viajes)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(DatosPorRolInterceptor)
@Controller()
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get('cargas/mis-cargas')
  @Roles(RolUsuario.CLIENTE, RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Obtener cargas asociadas al cliente autenticado con filtro por estado y búsqueda',
  })
  @ApiQuery({
    name: 'estado',
    required: false,
    enum: ['en_curso', 'completados'],
  })
  @ApiQuery({
    name: 'q',
    required: false,
    description: 'Buscar por código de contenedor, buque, viaje o puerto',
  })
  @ApiResponse({ status: 200, description: 'Cargas obtenidas correctamente' })
  async obtenerMisCargas(
    @CurrentUser() user: JwtPayload,
    @Query('estado') estado?: string,
    @Query('q') busqueda?: string,
  ) {
    const data = await this.trackingService.obtenerMisCargas(
      user,
      estado,
      busqueda,
    );
    return {
      message: 'Cargas obtenidas correctamente',
      data,
    };
  }

  @Get('cargas/resumen-cliente')
  @Roles(RolUsuario.CLIENTE, RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Obtener resumen de métricas rápidas y envío destacado para la pantalla Inicio (Home Cliente)',
  })
  @ApiResponse({
    status: 200,
    description: 'Resumen del cliente obtenido correctamente',
  })
  async obtenerResumenCliente(@CurrentUser() user: JwtPayload) {
    const data = await this.trackingService.obtenerResumenCliente(user);
    return {
      message: 'Resumen del cliente obtenido correctamente',
      data,
    };
  }

  @Get('cargas/notificaciones')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Obtener notificaciones persistidas (MongoDB) y de seguimiento para el usuario autenticado',
  })
  @ApiResponse({
    status: 200,
    description: 'Notificaciones obtenidas correctamente',
  })
  async obtenerNotificacionesCliente(@CurrentUser() user: JwtPayload) {
    const data = await this.trackingService.obtenerNotificacionesCliente(user);
    return {
      message: 'Notificaciones obtenidas correctamente',
      data,
    };
  }

  @Patch('cargas/notificaciones/leer-todas')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Marcar todas las notificaciones del usuario como leídas en MongoDB y Redis (notificaciones:leidas:{idUsuario})',
  })
  @ApiResponse({
    status: 200,
    description: 'Todas las notificaciones marcadas como leídas',
  })
  async marcarTodasLeidas(@CurrentUser() user: JwtPayload) {
    const data =
      await this.trackingService.marcarTodasNotificacionesLeidas(user);
    return {
      message: 'Notificaciones marcadas como leídas',
      data,
    };
  }

  @Patch('cargas/notificaciones/:id/leer')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Marcar una notificación específica como leída en MongoDB y Redis',
  })
  @ApiResponse({
    status: 200,
    description: 'Notificación marcada como leída',
  })
  async marcarNotificacionLeida(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.trackingService.marcarNotificacionLeida(user, id);
    return {
      message: 'Notificación marcada como leída',
      data,
    };
  }

  @Get('cargas')
  @Roles(RolUsuario.ADMIN, RolUsuario.GERENTE, RolUsuario.OPERADOR)
  @ApiQuery({ name: 'viajeId', required: false })
  @ApiQuery({ name: 'clienteId', required: false })
  @ApiQuery({ name: 'q', required: false })
  @ApiOperation({
    summary:
      'Listar todos los contenedores registrados con filtro por viaje, cliente o texto (Admin/Gerente/Operador)',
  })
  @ApiResponse({ status: 200, description: 'Lista de cargas obtenida' })
  async listarTodasCargas(
    @Query('viajeId') viajeId?: string,
    @Query('clienteId') clienteId?: string,
    @Query('q') q?: string,
  ) {
    const data = await this.trackingService.listarTodasCargas({
      viajeId,
      clienteId,
      q,
    });
    return {
      message: 'Cargas obtenidas correctamente',
      data,
    };
  }

  @Get('cargas/:id/manifiesto')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Obtener datos completos del Manifiesto Aduanero (BL) de un contenedor para descarga en PDF',
  })
  @ApiResponse({
    status: 200,
    description: 'Manifiesto aduanero generado correctamente',
  })
  async obtenerManifiestoCarga(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.trackingService.obtenerManifiestoCarga(id, user);
    return {
      message: 'Manifiesto aduanero obtenido correctamente',
      data,
    };
  }

  @Get('cargas/:id')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Obtener detalle técnico completo de un contenedor (Detalle Pedido) por ID o código (#CN-9823)',
  })
  @ApiResponse({
    status: 200,
    description: 'Detalle del contenedor obtenido correctamente',
  })
  async obtenerDetalleCarga(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.trackingService.obtenerDetalleCarga(id, user);
    return {
      message: 'Detalle del contenedor obtenido correctamente',
      data,
    };
  }

  @Get('cargas/:id/timeline')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary:
      'Obtener historial vertical de eventos (Timeline) de un contenedor',
  })
  @ApiResponse({ status: 200, description: 'Timeline obtenido' })
  async obtenerTimeline(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.trackingService.obtenerTimeline(id, user);
    return {
      message: 'Timeline obtenido',
      data,
    };
  }

  @Post('cargas')
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolUsuario.ADMIN, RolUsuario.GERENTE)
  @ApiOperation({
    summary:
      'Registrar un nuevo contenedor/carga asociado a un viaje y a un cliente',
  })
  @ApiResponse({ status: 201, description: 'Carga registrada correctamente' })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 404, description: 'Cliente o viaje no encontrado' })
  @ApiResponse({ status: 409, description: 'Código de contenedor duplicado' })
  async crearCarga(@Body() dto: CreateCargaDto) {
    const data = await this.trackingService.crearCarga(dto);
    return {
      message: 'Carga registrada correctamente',
      data,
    };
  }

  @Patch('cargas/:id')
  @Roles(RolUsuario.ADMIN, RolUsuario.GERENTE)
  @ApiOperation({
    summary:
      'Actualizar datos de una carga/contenedor y ajustar el resumen de carga del viaje (Admin/Gerente)',
  })
  @ApiResponse({ status: 200, description: 'Carga actualizada correctamente' })
  @ApiResponse({ status: 400, description: 'Identificador inválido o datos inválidos' })
  @ApiResponse({ status: 404, description: 'Contenedor, cliente o viaje no encontrado' })
  @ApiResponse({ status: 409, description: 'Código de contenedor duplicado' })
  async actualizarCarga(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateCargaDto,
  ) {
    const data = await this.trackingService.actualizarCarga(id, dto);
    return {
      message: 'Carga actualizada correctamente',
      data,
    };
  }

  @Delete('cargas/:id')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Eliminar un contenedor/carga y descontar del resumen del viaje (Admin)',
  })
  @ApiResponse({ status: 200, description: 'Carga eliminada correctamente' })
  @ApiResponse({ status: 400, description: 'Identificador inválido' })
  @ApiResponse({ status: 404, description: 'Contenedor no encontrado' })
  async eliminarCarga(@Param('id', ParseObjectIdPipe) id: string) {
    const data = await this.trackingService.eliminarCarga(id);
    return {
      message: 'Carga eliminada correctamente',
      data,
    };
  }

  @Post('cargas/:id/eventos')
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolUsuario.OPERADOR, RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Agregar un nuevo hito/evento al timeline de un contenedor (Operador/Admin)',
  })
  @ApiResponse({
    status: 201,
    description: 'Evento agregado al timeline del contenedor',
  })
  async agregarEventoTimeline(
    @Param('id') id: string,
    @Body() dto: AddEventoTimelineDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.trackingService.agregarEventoTimeline(
      id,
      dto,
      user.sub,
    );
    return {
      message: 'Evento agregado al timeline del contenedor',
      data,
    };
  }

  @Patch('cargas/:id/eventos/:idx')
  @Roles(RolUsuario.OPERADOR, RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Actualizar un hito/evento existente del timeline de un contenedor por índice',
  })
  @ApiResponse({
    status: 200,
    description: 'Evento del timeline actualizado correctamente',
  })
  @ApiResponse({
    status: 400,
    description: 'Identificador inválido o índice de evento fuera de rango',
  })
  @ApiResponse({ status: 404, description: 'Contenedor no encontrado' })
  async actualizarEventoTimeline(
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('idx') idx: string,
    @Body() dto: UpdateEventoTimelineDto,
  ) {
    const data = await this.trackingService.actualizarEventoTimeline(
      id,
      idx,
      dto,
    );
    return {
      message: 'Evento del timeline actualizado correctamente',
      data,
    };
  }

  @Get('viajes')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Listar viajes marítimos con buque y puertos de origen/destino',
  })
  @ApiResponse({ status: 200, description: 'Viajes obtenidos correctamente' })
  async listarViajes() {
    const data = await this.trackingService.listarViajes();
    return {
      message: 'Viajes obtenidos correctamente',
      data,
    };
  }

  @Get('viajes/:id')
  @Roles(
    RolUsuario.CLIENTE,
    RolUsuario.OPERADOR,
    RolUsuario.GERENTE,
    RolUsuario.ADMIN,
  )
  @ApiOperation({
    summary: 'Obtener detalle de un viaje marítimo por ID o código',
  })
  @ApiResponse({ status: 200, description: 'Detalle del viaje obtenido' })
  async obtenerViajePorId(@Param('id') id: string) {
    const data = await this.trackingService.obtenerViajePorId(id);
    return {
      message: 'Detalle del viaje obtenido correctamente',
      data,
    };
  }

  @Post('viajes')
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolUsuario.ADMIN, RolUsuario.GERENTE)
  @ApiOperation({
    summary: 'Programar un nuevo viaje marítimo en una ruta (Admin/Gerente)',
  })
  @ApiResponse({ status: 201, description: 'Viaje programado correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Puertos origen/destino iguales o fechas inválidas',
  })
  @ApiResponse({
    status: 404,
    description: 'Buque, puerto de origen o puerto de destino no encontrado',
  })
  @ApiResponse({ status: 409, description: 'Ya existe un viaje con el mismo código' })
  async crearViaje(@Body() dto: CreateViajeDto) {
    const data = await this.trackingService.crearViaje(dto);
    return {
      message: 'Viaje programado correctamente',
      data,
    };
  }

  @Patch('viajes/:id')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Editar programación completa de un viaje marítimo (buque, rutas, fechas, finanzas)',
  })
  @ApiResponse({ status: 200, description: 'Viaje actualizado correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Identificador inválido, puertos iguales o fechas inválidas',
  })
  @ApiResponse({
    status: 404,
    description: 'Viaje, buque o puerto no encontrado',
  })
  async actualizarViaje(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateViajeDto,
  ) {
    const data = await this.trackingService.actualizarViaje(id, dto);
    return {
      message: 'Viaje actualizado correctamente',
      data,
    };
  }

  @Patch('viajes/:id/estado')
  @Roles(RolUsuario.OPERADOR, RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Actualizar estado del viaje o coordenadas GeoJSON (pin en el mapa) y sincronizar alertas en Redis',
  })
  @ApiResponse({ status: 200, description: 'Viaje actualizado correctamente' })
  async actualizarEstadoViaje(
    @Param('id') id: string,
    @Body() dto: UpdateEstadoViajeDto,
  ) {
    const data = await this.trackingService.actualizarEstadoViaje(id, dto);
    return {
      message: 'Viaje actualizado correctamente',
      data,
    };
  }

  @Delete('viajes/:id')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary: 'Eliminar un viaje programado sin cargas asignadas (Admin)',
  })
  @ApiResponse({ status: 200, description: 'Viaje eliminado correctamente' })
  @ApiResponse({ status: 400, description: 'Identificador inválido' })
  @ApiResponse({ status: 404, description: 'Viaje marítimo no encontrado' })
  @ApiResponse({
    status: 409,
    description: 'El viaje tiene contenedores asignados',
  })
  async eliminarViaje(@Param('id', ParseObjectIdPipe) id: string) {
    const data = await this.trackingService.eliminarViaje(id);
    return {
      message: 'Viaje eliminado correctamente',
      data,
    };
  }
}

