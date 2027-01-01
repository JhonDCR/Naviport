import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { GeoController } from './geo.controller';
import { GeoEvento, GeoEventoSchema, GeoPunto, GeoPuntoSchema } from './geo.schemas';
import { GeoService } from './geo.service';
import { ClimaService } from './panorama/clima.service';
import { PanoramaService } from './panorama/panorama.service';
import { VigilanciaService } from './panorama/vigilancia.service';
import { HistorialPosicionesService } from './historial-posiciones.service';
import { PosicionHistorica, PosicionHistoricaSchema } from './posicion-historica.schema';
import { PuertosGeoService } from './puertos-geo.service';

/**
 * Módulo geoespacial: puntos y geocercas en MongoDB (2dsphere), posiciones en vivo en Redis e historial en series temporales.
 * `panorama/` reúne el cálculo del mapa: rutas por mar, seguimiento de cada buque, pronóstico y vigilancia de geocercas.
 */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: GeoPunto.name, schema: GeoPuntoSchema },
      { name: GeoEvento.name, schema: GeoEventoSchema },
      { name: PosicionHistorica.name, schema: PosicionHistoricaSchema },
    ]),
  ],
  controllers: [GeoController],
  providers: [GeoService, PuertosGeoService, HistorialPosicionesService, PanoramaService, ClimaService, VigilanciaService],
  exports: [PuertosGeoService],
})
export class GeoModule {}
