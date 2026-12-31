import { Module } from '@nestjs/common';
import { KpisService } from './kpis.service';
import { KpisController } from './kpis.controller';
import { WebOperationsModule } from '../web-operations/web-operations.module';

@Module({
  imports: [WebOperationsModule],
  controllers: [KpisController],
  providers: [KpisService],
})
export class KpisModule {}
