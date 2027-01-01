import {
  BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseFloatPipe, Patch, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  CreateGeoPuntoDto, FlotaQueryDto, HistorialQueryDto, ListarEventosQueryDto, PosicionBuqueDto,
  UpdateGeoPuntoDto,
} from './dto/geo.dto';
import { GeoService } from './geo.service';
import { ClimaService } from './panorama/clima.service';
import { PanoramaService } from './panorama/panorama.service';
import { VigilanciaService } from './panorama/vigilancia.service';

/** Identificador de viaje para la posición en vivo: ObjectId o el identificador de un viaje simulado. */
const viajeIdValido = /^[A-Za-z0-9_-]{1,40}$/;

@ApiTags('Geoespacial: puntos, geocercas y posiciones en vivo (/geo)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('geo')
export class GeoController {
  constructor(
    private readonly geo: GeoService,
    private readonly panorama: PanoramaService,
    private readonly clima: ClimaService,
    private readonly vigilancia: VigilanciaService,
  ) {}

  @Get('puntos')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Listar puertos, waypoints, puntos de control y alertas con su geocerca (caché Redis)' })
  @ApiResponse({ status: 200, description: 'Puntos obtenidos correctamente' })
  async listarPuntos() {
    return { message: 'Puntos geográficos obtenidos correctamente', data: await this.geo.listarPuntos() };
  }

  @Get('puntos/cercanos')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Puntos dentro de un radio (consulta $nearSphere sobre el índice 2dsphere)' })
  @ApiQuery({ name: 'lat' }) @ApiQuery({ name: 'lng' }) @ApiQuery({ name: 'km', required: false })
  async puntosCercanos(
    @Query('lat', ParseFloatPipe) lat: number,
    @Query('lng', ParseFloatPipe) lng: number,
    @Query('km') km?: string,
  ) {
    const radio = km === undefined ? 500 : Number(km);
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || !Number.isFinite(radio) || radio <= 0 || radio > 20000) {
      throw new BadRequestException('Coordenadas o radio fuera de rango.');
    }
    return { message: 'Puntos cercanos obtenidos correctamente', data: await this.geo.puntosCercanos(lat, lng, radio) };
  }

  @Post('puntos')
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Crear un punto geográfico (Gerencia: solo alertas y puntos de control)' })
  @ApiResponse({ status: 201, description: 'Punto creado' })
  @ApiResponse({ status: 403, description: 'Tipo de punto no permitido para el rol' })
  async crearPunto(@Body() dto: CreateGeoPuntoDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Punto geográfico creado correctamente', data: await this.geo.crearPunto(dto, user) };
  }

  @Patch('puntos/:id')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Actualizar o mover un punto geográfico' })
  @ApiResponse({ status: 200, description: 'Punto actualizado' })
  async actualizarPunto(@Param('id') id: string, @Body() dto: UpdateGeoPuntoDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Punto geográfico actualizado correctamente', data: await this.geo.actualizarPunto(id, dto, user) };
  }

  @Delete('puntos/:id')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Eliminar un punto geográfico (solo Administración)' })
  @ApiResponse({ status: 200, description: 'Punto eliminado' })
  async eliminarPunto(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    await this.geo.eliminarPunto(id, user);
    return { message: 'Punto geográfico eliminado correctamente', data: null };
  }

  @Get('panorama')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Todo el mapa en una consulta: buques con su ruta, posición y llegada calculadas, y la actividad de cada puerto (caché 15 s)' })
  @ApiResponse({ status: 200, description: 'Panorama calculado correctamente' })
  async verPanorama() {
    return { message: 'Panorama obtenido correctamente', data: await this.panorama.obtener() };
  }

  @Get('clima')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Olas y viento que encontrará cada buque en los próximos días (Open-Meteo, caché 30 min)' })
  @ApiResponse({ status: 200, description: 'Pronóstico; `disponible: false` si el servicio externo no respondió' })
  async verClima() {
    return { message: 'Pronóstico obtenido correctamente', data: await this.clima.obtener() };
  }

  @Get('flota')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Última posición en vivo de cada viaje (Hash Redis geo:flota:posiciones); opcional: bbox y desde' })
  @ApiResponse({ status: 200, description: 'Posiciones en vivo obtenidas correctamente' })
  @ApiResponse({ status: 400, description: 'bbox o desde no válidos' })
  async flota(@Query() filtro: FlotaQueryDto) {
    return { message: 'Posiciones en vivo obtenidas correctamente', data: await this.geo.flota(filtro) };
  }

  @Get('flota/:viajeId/historial')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Historial de posiciones de un viaje (serie temporal `posiciones`) con su estela GeoJSON' })
  @ApiResponse({ status: 200, description: 'Historial obtenido correctamente' })
  @ApiResponse({ status: 400, description: 'Identificador o rango no válido' })
  async historial(@Param('viajeId') viajeId: string, @Query() filtro: HistorialQueryDto) {
    if (!viajeIdValido.test(viajeId)) throw new BadRequestException('Identificador de viaje no válido.');
    if (filtro.desde && filtro.hasta && Date.parse(filtro.desde) > Date.parse(filtro.hasta)) {
      throw new BadRequestException('desde debe ser anterior a hasta.');
    }
    return { message: 'Historial de posiciones obtenido correctamente', data: await this.geo.historialDeViaje(viajeId, filtro) };
  }

  @Put('flota/:viajeId/posicion')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN, RolUsuario.OPERADOR)
  @ApiOperation({ summary: 'Registrar la posición en vivo de un viaje (telemetría o simulador)' })
  async guardarPosicion(@Param('viajeId') viajeId: string, @Body() dto: PosicionBuqueDto) {
    if (!viajeIdValido.test(viajeId)) throw new BadRequestException('Identificador de viaje no válido.');
    const data = await this.geo.guardarPosicion(viajeId, dto);
    // La revisión de geocercas y desvíos no retrasa la respuesta a quien reporta.
    if (!dto.simulado) void this.vigilancia.revisar();
    return { message: 'Posición registrada correctamente', data };
  }

  @Get('eventos')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({ summary: 'Auditoría geográfica: cambios de puntos, cruces de geocercas y desvíos (filtros por tipo, viaje y fecha)' })
  @ApiResponse({ status: 200, description: 'Eventos obtenidos correctamente' })
  @ApiResponse({ status: 400, description: 'Filtro no válido' })
  async listarEventos(@Query() filtros: ListarEventosQueryDto) {
    return { message: 'Eventos geográficos obtenidos correctamente', data: await this.geo.listarEventos(filtros) };
  }
}
