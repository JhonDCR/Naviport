import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { GeoController } from './geo.controller';
import { GeoEvento, GeoEventoSchema, GeoPunto, GeoPuntoSchema } from './geo.schemas';
import { GeoService } from './geo.service';
import { HistorialPosicionesService } from './historial-posiciones.service';
import { PosicionHistorica, PosicionHistoricaSchema } from './posicion-historica.schema';
import { PuertosGeoService } from './puertos-geo.service';

/** Módulo geoespacial: puntos y geocercas en MongoDB (2dsphere), posiciones en vivo en Redis e historial en series temporales. */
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
  providers: [GeoService, PuertosGeoService, HistorialPosicionesService],
  exports: [PuertosGeoService],
})
export class GeoModule {}
