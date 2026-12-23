import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { RedisModule } from './redis/redis.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './modules/auth/auth.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { ScannerModule } from './modules/scanner/scanner.module';
import { IncidentsModule } from './modules/incidents/incidents.module';
import { KpisModule } from './modules/kpis/kpis.module';
import { FleetModule } from './modules/fleet/fleet.module';
import { SupportModule } from './modules/support/support.module';
import { PanelsModule } from './modules/panels/panels.module';
import { WebOperationsModule } from './modules/web-operations/web-operations.module';
import { QuotesModule } from './modules/quotes/quotes.module';
import { GeoModule } from './modules/geo/geo.module';
import { PushModule } from './modules/push/push.module';
import { getRequiredEnv } from './common/config/env.config';
import {
  AppThrottlerGuard,
  DEFAULT_THROTTLE_LIMIT,
  DEFAULT_THROTTLE_TTL,
} from './common/guards/app-throttler.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: getRequiredEnv(configService, 'MONGO_URI'),
        serverSelectionTimeoutMS: 3000,
      }),
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: DEFAULT_THROTTLE_TTL,
        limit: DEFAULT_THROTTLE_LIMIT,
      },
    ]),
    RedisModule,
    DatabaseModule,
    AuthModule,
    TrackingModule,
    ScannerModule,
    IncidentsModule,
    KpisModule,
    FleetModule,
    SupportModule,
    PanelsModule,
    WebOperationsModule,
    QuotesModule,
    GeoModule,
    PushModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: AppThrottlerGuard,
    },
  ],
})
export class AppModule {}
