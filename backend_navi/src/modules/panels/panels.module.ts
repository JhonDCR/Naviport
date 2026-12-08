import { Body, Controller, Get, Injectable, Module, NotFoundException, OnModuleInit, Param, ParseUUIDPipe, Put, UseGuards, BadRequestException } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { Model, Schema } from 'mongoose';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolUsuario } from '../../common/enums/rol.enum';
import type { JwtPayload } from '../../common/interfaces/api-response.interface';
import { Usuario, UsuarioSchema } from '../../database/schemas/usuario.schema';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { LayoutDto, PanelDto, PublicationDto, validateLayout } from './panels.dto';

interface Publication { board: PanelDto; recipientId: string }
interface Workspace { owner: string; layout?: LayoutDto; publications: Publication[] }
const modelName = 'WebPanelWorkspace';
const exampleOwner = 'naviport:example';
const publicationSchema = new Schema<Publication>({
  board: { type: Schema.Types.Mixed, required: true },
  recipientId: { type: String, required: true },
}, { _id: false });
const workspaceSchema = new Schema<Workspace>({
  owner: { type: String, required: true, unique: true },
  layout: { type: Schema.Types.Mixed },
  publications: { type: [publicationSchema], default: [] },
}, { collection: 'paneles_web', timestamps: true });
workspaceSchema.index({ 'publications.recipientId': 1 });

@Injectable()
export class PanelsService implements OnModuleInit {
  constructor(
    @InjectModel(modelName) private readonly workspaces: Model<Workspace>,
    @InjectModel(Usuario.name) private readonly users: Model<Usuario>,
  ) {}

  async onModuleInit() {
    await this.workspaces.init();
    const board: PanelDto = {
      id: randomUUID(), name: 'Resumen de operación', template: 'operation',
      widgets: [
        { kind: 'kpi', metric: 'containers', width: 4 },
        { kind: 'kpi', metric: 'tonnes', width: 4 },
        { kind: 'kpi', metric: 'ontime', width: 4 },
        { kind: 'area', metric: 'tonnes', width: 8 },
        { kind: 'donut', metric: 'states', width: 4 },
      ].map(widget => ({ ...widget, id: randomUUID(), period: 'all', color: '#005cff', height: 'normal' })),
    };
    await this.workspaces.updateOne({ owner: exampleOwner }, {
      $setOnInsert: { publications: [{ board, recipientId: '*' }] },
    }, { upsert: true });
  }

  /** Borradores del administrador y, por tablero, la última instantánea publicada con su destinatario (ID o `*`). */
  async drafts(owner: string) {
    const state = await this.workspaces.findOne({ owner }).select('layout publications').lean();
    if (!state?.layout) return null;
    const publications = (state.publications ?? []).map(({ board, recipientId }) => ({ board, recipient: recipientId }));
    return { ...state.layout, publications };
  }

  async save(owner: string, layout: LayoutDto) {
    validateLayout(layout);
    await this.workspaces.updateOne({ owner }, [{ $set: {
      layout: { $literal: layout },
      publications: { $filter: {
        input: { $ifNull: ['$publications', []] }, as: 'publication',
        cond: { $in: ['$$publication.board.id', { $literal: layout.boards.map(board => board.id) }] },
      } },
    } }], { upsert: true });
    return layout;
  }

  async publish(owner: string, id: string, { recipient, snapshot }: PublicationDto) {
    if (snapshot) validateLayout({ active: id, boards: [snapshot] });
    const manager = recipient === '*' ? null : await this.users.findOne({
      correo: recipient.toLowerCase(), rol: RolUsuario.GERENTE, activo: true,
    }).select('_id').lean();
    if (recipient !== '*' && !manager) throw new BadRequestException('Selecciona un gerente activo');
    const recipientId = manager ? String(manager._id) : '*';
    const result = await this.workspaces.updateOne({ owner, 'layout.boards.id': id }, [{ $set: {
      publications: { $concatArrays: [
        { $filter: { input: '$publications', as: 'item', cond: { $ne: ['$$item.board.id', id] } } },
        [{ board: snapshot ? { $literal: snapshot } : { $first: { $filter: {
          input: '$layout.boards', as: 'board', cond: { $eq: ['$$board.id', id] },
        } } }, recipientId: { $literal: recipientId } }],
      ] },
    } }]);
    if (!result.matchedCount) throw new NotFoundException('El panel no existe en tu cuenta');
    return { id };
  }

  async assigned(managerId: string) {
    const audience = ['*', managerId];
    const workspaces = await this.workspaces.find({ 'publications.recipientId': { $in: audience } }).select('publications').lean();
    return workspaces.flatMap(({ publications }) => publications
      .filter(item => audience.includes(item.recipientId)).map(item => item.board));
  }
}

@ApiTags('Paneles web (/paneles)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('paneles')
export class PanelsController {
  constructor(private readonly panels: PanelsService) {}

  @Get('borradores')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary: 'Obtener borradores de paneles analíticos del administrador autenticado',
  })
  @ApiResponse({ status: 200, description: 'Borradores consultados correctamente' })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol admin' })
  async drafts(@CurrentUser() user: JwtPayload) {
    return { message: 'Borradores consultados', data: (await this.panels.drafts(user.sub)) ?? { boards: [], active: '', publications: [] } };
  }

  @Put('borradores')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary: 'Guardar la disposición y widgets de los paneles borrador (Admin)',
  })
  @ApiResponse({ status: 200, description: 'Borradores guardados correctamente' })
  @ApiResponse({
    status: 400,
    description: 'Diseño de paneles o métricas de widgets inválidas',
  })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol admin' })
  async save(@CurrentUser() user: JwtPayload, @Body() layout: LayoutDto) {
    return { message: 'Borradores guardados', data: await this.panels.save(user.sub, layout) };
  }

  @Put(':id/publicacion')
  @Roles(RolUsuario.ADMIN)
  @ApiOperation({
    summary:
      'Publicar un panel analítico (identificado por UUID) para un gerente activo o para todos (*)',
  })
  @ApiResponse({ status: 200, description: 'Panel publicado correctamente' })
  @ApiResponse({
    status: 400,
    description: 'UUID inválido, snapshot inválido o gerente destinatario inactivo/inexistente',
  })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol admin' })
  @ApiResponse({ status: 404, description: 'El panel no existe en la cuenta del administrador' })
  async publish(@CurrentUser() user: JwtPayload, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: PublicationDto) {
    return { message: 'Panel publicado', data: await this.panels.publish(user.sub, id, body) };
  }

  @Get('asignados')
  @Roles(RolUsuario.GERENTE)
  @ApiOperation({
    summary: 'Obtener los paneles analíticos publicados asignados al gerente autenticado',
  })
  @ApiResponse({ status: 200, description: 'Paneles asignados obtenidos correctamente' })
  @ApiResponse({ status: 403, description: 'Acceso restringido a rol gerente' })
  async assigned(@CurrentUser() user: JwtPayload) {
    return { message: 'Paneles asignados', data: await this.panels.assigned(user.sub) };
  }
}

@Module({
  imports: [AuthModule, MongooseModule.forFeature([
    { name: modelName, schema: workspaceSchema }, { name: Usuario.name, schema: UsuarioSchema },
  ])],
  controllers: [PanelsController],
  providers: [PanelsService],
})
export class PanelsModule {}
