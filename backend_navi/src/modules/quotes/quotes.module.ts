import { BadRequestException, Body, ConflictException, Controller, Get, Injectable, Logger, Module, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Model, Schema, Types } from 'mongoose';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { Notificacion, NotificacionSchema } from '../../database/schemas/notificacion.schema';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { NewQuoteDto, QuoteDecisionDto, type QuoteStatus } from './quotes.dto';

interface Quote extends NewQuoteDto {
  clienteId: string;
  clienteNombre: string;
  estado: QuoteStatus;
  mensaje?: string;
  montoUSD?: number;
  decididoPor?: string;
  decididoEn?: Date;
  avisada?: boolean;
}

const modelName = 'WebQuote';
const quoteSchema = new Schema<Quote>({
  clienteId: { type: String, required: true },
  clienteNombre: { type: String, required: true },
  origen: { type: String, required: true },
  destino: { type: String, required: true },
  tipo: { type: String, required: true, enum: ['seco', 'refrigerado', 'especial'] },
  cantidad: { type: Number, required: true },
  detalle: String,
  estado: { type: String, enum: ['pendiente', 'aprobada', 'rechazada'], default: 'pendiente' },
  mensaje: String,
  montoUSD: Number,
  decididoPor: { type: String, select: false },
  decididoEn: Date,
  avisada: { type: Boolean, default: false, select: false },
}, { collection: 'cotizaciones_web', timestamps: true });
quoteSchema.index({ clienteId: 1, createdAt: -1 });
quoteSchema.index({ estado: 1, createdAt: -1 });
quoteSchema.index({ avisada: 1, decididoEn: 1 });

@Injectable()
class QuotesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuotesService.name);
  private timer?: ReturnType<typeof setInterval>;
  private dispatching = false;

  constructor(
    @InjectModel(modelName) private readonly quotes: Model<Quote>,
    @InjectModel(Notificacion.name) private readonly notices: Model<Notificacion>,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.retryNotices(), 20_000);
    this.timer.unref();
  }

  onModuleDestroy(): void { clearInterval(this.timer); }

  private async retryNotices(): Promise<void> {
    if (this.dispatching) return;
    this.dispatching = true;
    try {
      const pending = await this.quotes.find({ avisada: false, decididoEn: { $exists: true } })
        .sort({ decididoEn: 1 }).limit(40).lean();
      for (const record of pending) await this.notify(record).catch(error => this.noticeFailure(error));
    } catch {
      this.logger.warn('No se pudieron consultar los avisos de cotización pendientes');
    } finally {
      this.dispatching = false;
    }
  }

  async create(dto: NewQuoteDto, user: JwtPayload) {
    if (dto.origen.toLocaleLowerCase('es') === dto.destino.toLocaleLowerCase('es')) {
      throw new BadRequestException('El origen y el destino deben ser distintos.');
    }
    return this.quotes.create({ ...dto, clienteId: user.sub, clienteNombre: user.nombre });
  }

  async mine(owner: string) {
    const rows = await this.quotes.find({ clienteId: owner }).select('-clienteId -clienteNombre').sort({ createdAt: -1 }).limit(100).lean();
    return rows;
  }

  async inbox() {
    const pending = this.quotes.find({ estado: 'pendiente' }).sort({ createdAt: -1 }).limit(100).lean();
    const reviewed = this.quotes.find({ estado: { $ne: 'pendiente' } }).sort({ decididoEn: -1 }).limit(100).lean();
    const [first, last] = await Promise.all([pending, reviewed]);
    return [...first, ...last];
  }

  async decide(id: string, dto: QuoteDecisionDto, user: JwtPayload) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('Identificador inválido.');
    if (dto.estado === 'rechazada' && dto.montoUSD !== undefined) {
      throw new BadRequestException('Una solicitud rechazada no debe incluir un monto.');
    }
    const updated = await this.quotes.findOneAndUpdate({ _id: id, estado: 'pendiente' }, {
      $set: { ...dto, decididoPor: user.sub, decididoEn: new Date() },
    }, { new: true }).select('-decididoPor').lean();
    const record = updated ?? await this.quotes.findById(id).lean();
    if (!record) throw new NotFoundException('Cotización no encontrada.');
    if (record.estado !== dto.estado || record.mensaje !== dto.mensaje || record.montoUSD !== dto.montoUSD) {
      throw new ConflictException('La cotización ya tiene una decisión.');
    }
    await this.notify(record).catch(error => this.noticeFailure(error));
    return record;
  }

  private noticeFailure(error: unknown): void {
    this.logger.warn(error instanceof Error ? `Aviso de cotización pendiente: ${error.name}` : 'Aviso de cotización pendiente');
  }

  private async notify(record: Quote & { _id: Types.ObjectId }) {
    const referenciaId = String(record._id);
    await this.notices.updateOne({ _id: record._id, referenciaId }, {
      $set: { usuarioId: new Types.ObjectId(record.clienteId) },
      $setOnInsert: {
        tipo: 'sistema',
        titulo: `Cotización ${record.estado}`,
        mensaje: `${record.origen} → ${record.destino}. ${record.mensaje}`,
        leida: false,
        createdAt: record.decididoEn,
        updatedAt: record.decididoEn,
      },
    }, { upsert: true, timestamps: false });
    await this.quotes.updateOne({ _id: record._id }, { $set: { avisada: true } }, { timestamps: false });
  }
}

@ApiTags('Cotizaciones web')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cotizaciones')
class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  @Roles(RolUsuario.CLIENTE)
  async create(@Body() dto: NewQuoteDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Cotización solicitada', data: await this.quotes.create(dto, user) };
  }

  @Get('mias')
  @Roles(RolUsuario.CLIENTE)
  async mine(@CurrentUser() user: JwtPayload) {
    return { message: 'Cotizaciones consultadas', data: await this.quotes.mine(user.sub) };
  }

  @Get()
  @Roles(RolUsuario.ADMIN)
  async inbox() {
    return { message: 'Cotizaciones consultadas', data: await this.quotes.inbox() };
  }

  @Patch(':id/decision')
  @Roles(RolUsuario.ADMIN)
  async decide(@Param('id') id: string, @Body() dto: QuoteDecisionDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Decisión registrada', data: await this.quotes.decide(id, dto, user) };
  }
}

@Module({
  imports: [AuthModule, MongooseModule.forFeature([
    { name: modelName, schema: quoteSchema }, { name: Notificacion.name, schema: NotificacionSchema },
  ])],
  controllers: [QuotesController],
  providers: [QuotesService],
})
export class QuotesModule {}
