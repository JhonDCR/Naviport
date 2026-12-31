import { BadRequestException, Body, ConflictException, Controller, Get, Injectable, Logger, Module, NotFoundException, OnModuleDestroy, OnModuleInit, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Model, Schema, Types } from 'mongoose';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { Notificacion, NotificacionSchema } from '../../database/schemas/notificacion.schema';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  NewQuoteDto,
  QuoteDecisionDto,
  SimulatedPaymentDto,
  type QuoteStatus,
} from './quotes.dto';

interface SimulatedPaymentAttempt {
  referencia: string;
  resultado: 'aprobado' | 'rechazado';
  fecha: Date;
  montoUSD: number;
  simulado: true;
}

interface SimulatedPayment {
  estado: 'aprobado' | 'rechazado';
  referencia: string;
  fecha: Date;
  montoUSD: number;
  simulado: true;
}

interface SimulatedReceipt {
  numero: string;
  fechaEmision: Date;
  referenciaPago: string;
  montoUSD: number;
  aviso: string;
}

interface Quote extends NewQuoteDto {
  clienteId: string;
  clienteNombre: string;
  estado: QuoteStatus;
  mensaje?: string;
  montoUSD?: number;
  decididoPor?: string;
  decididoEn?: Date;
  avisada?: boolean;
  aceptadaEn?: Date;
  pagoSimulado?: SimulatedPayment;
  intentosPagoSimulados?: SimulatedPaymentAttempt[];
  comprobanteSimulado?: SimulatedReceipt;
}

const modelName = 'WebQuote';
const paymentAttemptSchema = new Schema<SimulatedPaymentAttempt>(
  {
    referencia: { type: String, required: true },
    resultado: { type: String, required: true, enum: ['aprobado', 'rechazado'] },
    fecha: { type: Date, required: true },
    montoUSD: { type: Number, required: true, min: 0.01 },
    simulado: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);
const simulatedPaymentSchema = new Schema<SimulatedPayment>(
  {
    estado: { type: String, required: true, enum: ['aprobado', 'rechazado'] },
    referencia: { type: String, required: true },
    fecha: { type: Date, required: true },
    montoUSD: { type: Number, required: true, min: 0.01 },
    simulado: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);
const receiptSchema = new Schema<SimulatedReceipt>(
  {
    numero: { type: String, required: true },
    fechaEmision: { type: Date, required: true },
    referenciaPago: { type: String, required: true },
    montoUSD: { type: Number, required: true, min: 0.01 },
    aviso: { type: String, required: true },
  },
  { _id: false },
);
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
  aceptadaEn: Date,
  pagoSimulado: { type: simulatedPaymentSchema },
  intentosPagoSimulados: { type: [paymentAttemptSchema], default: [] },
  comprobanteSimulado: { type: receiptSchema },
}, { collection: 'cotizaciones_web', timestamps: true });
quoteSchema.index({ clienteId: 1, createdAt: -1 });
quoteSchema.index({ estado: 1, createdAt: -1 });
quoteSchema.index({ avisada: 1, decididoEn: 1 });

@Injectable()
export class QuotesService implements OnModuleInit, OnModuleDestroy {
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

  private async findOwnedQuote(id: string, owner: string) {
    if (!/^[a-f\d]{24}$/i.test(id)) throw new BadRequestException('Identificador inválido.');
    const quote = await this.quotes.findOne({ _id: id, clienteId: owner }).lean();
    if (!quote) throw new NotFoundException('Cotización no encontrada.');
    return quote;
  }

  async accept(id: string, user: JwtPayload) {
    const quote = await this.findOwnedQuote(id, user.sub);
    if (quote.estado !== 'aprobada') {
      throw new ConflictException('Solo puedes aceptar una cotización aprobada.');
    }
    if (quote.aceptadaEn || quote.pagoSimulado?.estado === 'aprobado') return quote;

    const accepted = await this.quotes.findOneAndUpdate(
      { _id: id, clienteId: user.sub, estado: 'aprobada', aceptadaEn: { $exists: false } },
      { $set: { aceptadaEn: new Date() } },
      { new: true },
    ).lean();
    if (accepted) {
      await this.notices
        .create({
          rolDestino: 'admin',
          tipo: 'sistema',
          titulo: 'Cotización aceptada por cliente',
          mensaje: `${accepted.clienteNombre} aceptó la cotización ${accepted.origen} -> ${accepted.destino} por $${accepted.montoUSD ?? 0} USD.`,
          referenciaId: id,
          leida: false,
        })
        .catch(error => this.noticeFailure(error));
      return accepted;
    }

    const current = await this.findOwnedQuote(id, user.sub);
    if (current.aceptadaEn) return current;
    throw new ConflictException('La cotización cambió. Actualiza e inténtalo de nuevo.');
  }

  async simulatePayment(id: string, dto: SimulatedPaymentDto, user: JwtPayload) {
    const quote = await this.findOwnedQuote(id, user.sub);
    if (quote.estado !== 'aprobada') {
      throw new ConflictException('Solo puedes pagar una cotización aprobada.');
    }
    if (!quote.aceptadaEn) {
      throw new ConflictException('Acepta la cotización antes de simular el pago.');
    }
    if (quote.pagoSimulado?.estado === 'aprobado') return quote;
    if (!quote.montoUSD || quote.montoUSD <= 0) {
      throw new ConflictException('La cotización no tiene un monto válido.');
    }

    const fecha = new Date();
    const referencia = `SIM-${new Types.ObjectId().toHexString().toUpperCase()}`;
    const attempt: SimulatedPaymentAttempt = {
      referencia,
      resultado: dto.resultado,
      fecha,
      montoUSD: quote.montoUSD,
      simulado: true,
    };
    const setFields: Record<string, unknown> = {
      pagoSimulado: {
        estado: dto.resultado,
        referencia,
        fecha,
        montoUSD: quote.montoUSD,
        simulado: true,
      },
    };

    const updateOps: Record<string, unknown> = {
      $set: setFields,
      $push: { intentosPagoSimulados: attempt },
    };

    if (dto.resultado === 'aprobado') {
      setFields['comprobanteSimulado'] = {
        numero: `SIM-${fecha.getFullYear()}-${id.slice(-8).toUpperCase()}`,
        fechaEmision: fecha,
        referenciaPago: referencia,
        montoUSD: quote.montoUSD,
        aviso: 'Comprobante académico. No es una factura fiscal.',
      } satisfies SimulatedReceipt;
    } else {
      updateOps['$unset'] = { comprobanteSimulado: '' };
    }

    const updated = await this.quotes.findOneAndUpdate(
      {
        _id: id,
        clienteId: user.sub,
        estado: 'aprobada',
        aceptadaEn: { $exists: true },
        'pagoSimulado.estado': { $ne: 'aprobado' },
      },
      updateOps,
      { new: true },
    ).lean();
    if (updated) {
      if (dto.resultado === 'aprobado') {
        await this.notices
          .create({
            rolDestino: 'admin',
            tipo: 'sistema',
            titulo: 'Pago simulado aprobado en cotización',
            mensaje: `${updated.clienteNombre} aprobó el pago simulado ($${updated.montoUSD ?? 0} USD) para ${updated.origen} -> ${updated.destino}. Cotización lista para creación manual de carga.`,
            referenciaId: id,
            leida: false,
          })
          .catch(error => this.noticeFailure(error));
      }
      return updated;
    }

    const current = await this.findOwnedQuote(id, user.sub);
    if (current.pagoSimulado?.estado === 'aprobado') return current;
    throw new ConflictException('No se pudo registrar el pago simulado. Actualiza e inténtalo de nuevo.');
  }

  async simulatedReceipt(id: string, owner: string) {
    const quote = await this.findOwnedQuote(id, owner);
    if (quote.pagoSimulado?.estado !== 'aprobado' || !quote.comprobanteSimulado) {
      throw new NotFoundException('No hay un comprobante de pago simulado para esta cotización.');
    }
    return {
      ...quote.comprobanteSimulado,
      cliente: quote.clienteNombre,
      origen: quote.origen,
      destino: quote.destino,
      tipo: quote.tipo,
      cantidad: quote.cantidad,
      simulado: true,
    };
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

@ApiTags('Cotizaciones web (/cotizaciones)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('cotizaciones')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  @Roles(RolUsuario.CLIENTE)
  @ApiOperation({
    summary: 'Solicitar una nueva cotización de transporte marítimo (Cliente)',
  })
  @ApiResponse({ status: 201, description: 'Cotización solicitada correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Datos inválidos o puertos de origen y destino idénticos',
  })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol cliente' })
  async create(@Body() dto: NewQuoteDto, @CurrentUser() user: JwtPayload) {
    return { message: 'Cotización solicitada', data: await this.quotes.create(dto, user) };
  }

  @Get('mias')
  @Roles(RolUsuario.CLIENTE)
  @ApiOperation({
    summary: 'Listar las cotizaciones solicitadas por el cliente autenticado',
  })
  @ApiResponse({ status: 200, description: 'Cotizaciones del cliente consultadas' })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol cliente' })
  async mine(@CurrentUser() user: JwtPayload) {
    return { message: 'Cotizaciones consultadas', data: await this.quotes.mine(user.sub) };
  }

  @Patch(':id/aceptar')
  @Roles(RolUsuario.CLIENTE)
  @ApiOperation({
    summary: 'Aceptar una cotización aprobada para iniciar el pago simulado',
  })
  @ApiResponse({ status: 200, description: 'Cotización aceptada' })
  @ApiResponse({ status: 400, description: 'Identificador inválido' })
  @ApiResponse({ status: 404, description: 'Cotización no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'La cotización no está aprobada o cambió de estado',
  })
  async accept(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return { message: 'Cotización aceptada', data: await this.quotes.accept(id, user) };
  }

  @Post(':id/pago-simulado')
  @Roles(RolUsuario.CLIENTE)
  @ApiOperation({
    summary: 'Registrar un resultado de pago exclusivamente simulado',
  })
  @ApiResponse({ status: 201, description: 'Intento de pago simulado registrado' })
  @ApiResponse({ status: 400, description: 'Identificador o resultado inválido' })
  @ApiResponse({ status: 404, description: 'Cotización no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'La cotización no está aprobada/aceptada o carece de monto válido',
  })
  async simulatePayment(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: SimulatedPaymentDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return {
      message: 'Intento de pago simulado registrado',
      data: await this.quotes.simulatePayment(id, dto, user),
    };
  }

  @Get(':id/comprobante-simulado')
  @Roles(RolUsuario.CLIENTE)
  @ApiOperation({
    summary: 'Obtener el comprobante académico de un pago simulado aprobado',
  })
  @ApiResponse({ status: 200, description: 'Comprobante simulado obtenido' })
  @ApiResponse({ status: 400, description: 'Identificador inválido' })
  @ApiResponse({
    status: 404,
    description: 'Cotización no encontrada o sin comprobante de pago simulado aprobado',
  })
  async simulatedReceipt(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return {
      message: 'Comprobante simulado obtenido',
      data: await this.quotes.simulatedReceipt(id, user.sub),
    };
  }

  @Get()
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary: 'Consultar bandeja de cotizaciones pendientes y decididas (Admin)',
  })
  @ApiResponse({ status: 200, description: 'Bandeja de cotizaciones obtenida' })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol admin' })
  async inbox() {
    return { message: 'Cotizaciones consultadas', data: await this.quotes.inbox() };
  }

  @Patch(':id/decision')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary: 'Aprobar (con monto USD) o rechazar una solicitud de cotización (Admin)',
  })
  @ApiResponse({ status: 200, description: 'Decisión registrada correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Identificador inválido o monto incluido en rechazo',
  })
  @ApiResponse({ status: 404, description: 'Cotización no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'La cotización ya tiene una decisión diferente',
  })
  async decide(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: QuoteDecisionDto,
    @CurrentUser() user: JwtPayload,
  ) {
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
