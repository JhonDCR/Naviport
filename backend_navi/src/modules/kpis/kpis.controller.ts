import {
  Controller,
  Delete,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { KpisService } from './kpis.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { reportRange } from './kpis-report-range';

@ApiTags('KPIs y Analítica (/kpis)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('kpis')
export class KpisController {
  constructor(private readonly kpisService: KpisService) {}

  @Get('resumen')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Obtener resumen de KPIs gerenciales desde caché Redis (kpi:resumen, TTL 300s) o agregación MongoDB',
  })
  @ApiResponse({ status: 200, description: 'Resumen de KPIs obtenido' })
  async obtenerResumen() {
    const data = await this.kpisService.obtenerResumen();
    return {
      message: 'Resumen de KPIs obtenido',
      data,
    };
  }

  @Get('reportes')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiQuery({
    name: 'periodo',
    required: false,
    enum: ['mes', 'trimestre', 'anio'],
  })
  @ApiOperation({
    summary:
      'Obtener analítica operativa y financiera para la vista Reportes (caché Redis kpi:reportes:{periodo})',
  })
  @ApiResponse({ status: 200, description: 'Reportes gerenciales obtenidos' })
  async obtenerReportes(@Query('periodo') periodo?: string) {
    const data = await this.kpisService.obtenerReportes(periodo);
    return {
      message: 'Reportes gerenciales obtenidos correctamente',
      data,
    };
  }

  @Get('reportes/exportar-csv')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiQuery({
    name: 'periodo',
    required: false,
    enum: ['mes', 'trimestre', 'anio'],
  })
  @ApiOperation({
    summary:
      'Exportar reporte financiero y de viajes en formato CSV para descarga desde Dashboard',
  })
  @ApiResponse({ status: 200, description: 'CSV de reporte generado' })
  async exportarCsv(@Query('periodo') periodo?: string) {
    const data = await this.kpisService.exportarReportesCsv(periodo);
    return {
      message: 'Reporte CSV generado correctamente',
      data,
    };
  }

  @Get('reportes/rango')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiQuery({ name: 'desde', example: '2026-10-01', description: 'Fecha inicial inclusive (AAAA-MM-DD, UTC-5)' })
  @ApiQuery({ name: 'hasta', example: '2026-11-30', description: 'Fecha final inclusive (AAAA-MM-DD, UTC-5)' })
  @ApiOperation({
    summary:
      'Obtener reporte gerencial operativo y financiero para un rango personalizado de fechas de salida',
  })
  @ApiResponse({ status: 200, description: 'Reporte por rango obtenido' })
  @ApiResponse({
    status: 400,
    description: 'Parámetros desde/hasta faltantes, con formato inválido o rango invertido',
  })
  async rango(@Query('desde') desde: string, @Query('hasta') hasta: string) {
    return { message: 'Reporte por rango obtenido', data: await this.kpisService.obtenerReportes(undefined, reportRange(desde, hasta)) };
  }

  @Get('reportes/rango/exportar-csv')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiQuery({ name: 'desde', example: '2026-10-01', description: 'Fecha inicial inclusive (AAAA-MM-DD, UTC-5)' })
  @ApiQuery({ name: 'hasta', example: '2026-11-30', description: 'Fecha final inclusive (AAAA-MM-DD, UTC-5)' })
  @ApiOperation({
    summary:
      'Exportar reporte financiero y de viajes en formato CSV para un rango personalizado de fechas',
  })
  @ApiResponse({ status: 200, description: 'CSV por rango generado correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Parámetros desde/hasta faltantes, con formato inválido o rango invertido',
  })
  async rangoCsv(@Query('desde') desde: string, @Query('hasta') hasta: string) {
    return { message: 'CSV por rango generado', data: await this.kpisService.exportarReportesCsv(undefined, reportRange(desde, hasta)) };
  }

  @Get('alertas-activas')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Obtener alertas operativas críticas desde el Set de Redis (alertas:activas)',
  })
  @ApiResponse({ status: 200, description: 'Alertas críticas activas' })
  async obtenerAlertasActivas() {
    const data = await this.kpisService.obtenerAlertasActivas();
    return {
      message: 'Alertas críticas activas',
      data,
    };
  }

  @Delete('alertas-activas/:id')
  @Roles(RolUsuario.GERENTE, RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Resolver y eliminar una alerta crítica del Set de Redis (SREM alertas:activas)',
  })
  @ApiParam({
    name: 'id',
    example: 'viaje_retrasado:V-2026-014',
    description: 'Identificador completo de la alerta en Redis',
  })
  @ApiResponse({ status: 200, description: 'Alerta resuelta y eliminada' })
  async resolverAlerta(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const data = await this.kpisService.resolverAlertaActiva(id, user);
    return {
      message: 'Alerta crítica resuelta y eliminada de Redis',
      data,
    };
  }
}

