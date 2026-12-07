import { BadRequestException, Body, ConflictException, Controller, Get, Injectable, Module, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import { IsIn } from 'class-validator';
import { Model, Schema } from 'mongoose';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { AuditoriaLog, AuditoriaLogSchema } from '../../database/schemas/auditoria-log.schema';
import { RedisService } from '../../redis/redis.service';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { WebAuditInterceptor } from './web-audit.interceptor';

type State = 'nueva' | 'en_atencion' | 'resuelta';
interface AlertEntry { state: State; at: string; by: string; event?: string }
interface WebAlert { reference: string; state: State; updated: string; history: AlertEntry[] }
const alertModel = 'WebOperationalAlert';
const cursorPattern = /^\d{1,16}-\d{1,16}$/;
const entrySchema = new Schema<AlertEntry>({ state: String, at: String, by: String, event: String }, { _id: false });
const schema = new Schema<WebAlert>({
  reference: { type: String, required: true, unique: true },
  state: { type: String, required: true },
  updated: { type: String, required: true, index: true },
  history: { type: [entrySchema], default: [] },
}, { collection: 'alertas_web' });

class TransitionDto {
  @IsIn(['en_atencion', 'resuelta']) estado: 'en_atencion' | 'resuelta';
}

@Injectable()
export class WebAlertsService {
  private cursor = '0-0';
  private syncing?: Promise<void>;

  constructor(@InjectModel(alertModel) private readonly alerts: Model<WebAlert>, private readonly redis: RedisService) {}

  private async project(): Promise<void> {
    await this.alerts.init();
    while (true) {
      const events = await this.redis.webAlertEvents(this.cursor);
      for (const event of events) {
        await this.alerts.updateOne({ reference: event.reference }, {
          $setOnInsert: { reference: event.reference, state: event.state, updated: event.at },
        }, { upsert: true });
        await this.alerts.updateOne({ reference: event.reference, 'history.event': { $ne: event.id } }, {
          $set: { state: event.state, updated: event.at },
          $push: { history: { state: event.state, at: event.at, by: 'Sistema', event: event.id } },
        });
        this.cursor = event.id;
      }
      if (events.length < 100) return;
    }
  }

  private sync(): Promise<void> {
    return this.syncing ??= this.project().finally(() => { this.syncing = undefined; });
  }

  async list() {
    await this.sync();
    return this.alerts.find().sort({ updated: -1 }).limit(200).lean();
  }

  async events(after?: string) {
    if (after !== undefined && !cursorPattern.test(after)) throw new BadRequestException('Cursor de alertas inválido');
    const events = await this.redis.webAlertEvents(after);
    return { events, cursor: events.at(-1)?.id ?? after ?? '0-0' };
  }

  async transition(id: string, state: TransitionDto['estado'], user: JwtPayload) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('Identificador inválido');
    await this.sync();
    const previous: State = state === 'en_atencion' ? 'nueva' : 'en_atencion';
    const at = new Date().toISOString();
    const result = await this.alerts.findOneAndUpdate({ _id: id, state: previous }, {
      $set: { state, updated: at }, $push: { history: { state, at, by: user.nombre } },
    }, { new: true }).lean();
    if (!result) throw new ConflictException('La alerta cambió de estado o ya no existe');
    return result;
  }
}

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RolUsuario.GERENTE)
@Controller('alertas-web')
export class WebAlertsController {
  constructor(private readonly alerts: WebAlertsService) {}

  @Get()
  async list() { return { message: 'Alertas consultadas', data: await this.alerts.list() }; }

  @Get('eventos')
  async events(@Query('desde') after?: string) {
    return { message: 'Eventos de alertas', data: await this.alerts.events(after) };
  }

  @Patch(':id/estado')
  async transition(@Param('id') id: string, @Body() body: TransitionDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Alerta actualizada', data: await this.alerts.transition(id, body.estado, user) };
  }
}

@Module({
  imports: [AuthModule, MongooseModule.forFeature([
    { name: alertModel, schema }, { name: AuditoriaLog.name, schema: AuditoriaLogSchema },
  ])],
  controllers: [WebAlertsController],
  providers: [WebAlertsService, { provide: APP_INTERCEPTOR, useClass: WebAuditInterceptor }],
})
export class WebOperationsModule {}
