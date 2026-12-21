import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { GeoController } from './geo.controller';
import { GeoEvento, GeoEventoSchema, GeoPunto, GeoPuntoSchema } from './geo.schemas';
import { GeoService } from './geo.service';
import { PuertosGeoService } from './puertos-geo.service';

/** Módulo geoespacial: puntos y geocercas en MongoDB (2dsphere) y posiciones en vivo en Redis. */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: GeoPunto.name, schema: GeoPuntoSchema },
      { name: GeoEvento.name, schema: GeoEventoSchema },
    ]),
  ],
  controllers: [GeoController],
  providers: [GeoService, PuertosGeoService],
  exports: [PuertosGeoService],
})
export class GeoModule {}
