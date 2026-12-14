import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { PanelsService } from './panels.module';
import { Usuario } from '../../database/schemas/usuario.schema';
import type { LayoutDto } from './panels.dto';

describe('PanelsService', () => {
  let service: PanelsService;

  const mockWorkspaceModel = {
    init: jest.fn().mockResolvedValue(undefined),
    findOne: jest.fn(),
    find: jest.fn(),
    updateOne: jest.fn(),
  };

  const mockUserModel = {
    findOne: jest.fn(),
  };

  const buildValidLayout = (): LayoutDto => {
    const boardId = randomUUID();
    return {
      active: boardId,
      boards: [
        {
          id: boardId,
          name: 'Tablero Ejecutivo',
          template: 'operation',
          widgets: [
            {
              id: randomUUID(),
              kind: 'kpi',
              metric: 'containers',
              period: 'all',
              color: '#005cff',
              width: 4,
              height: 'normal',
            },
          ],
        },
      ],
    };
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PanelsService,
        {
          provide: getModelToken('WebPanelWorkspace'),
          useValue: mockWorkspaceModel,
        },
        { provide: getModelToken(Usuario.name), useValue: mockUserModel },
      ],
    }).compile();

    service = module.get<PanelsService>(PanelsService);
  });

  it('returns saved draft layout with its publications, or null when no drafts exist', async () => {
    const layout = buildValidLayout();
    mockWorkspaceModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ layout }),
      }),
    });

    expect(await service.drafts('admin-1')).toEqual({ ...layout, publications: [] });

    const board = layout.boards[0];
    mockWorkspaceModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ layout, publications: [{ board, recipientId: '*' }] }),
      }),
    });

    expect(await service.drafts('admin-1')).toEqual({ ...layout, publications: [{ board, recipient: '*' }] });

    mockWorkspaceModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      }),
    });

    expect(await service.drafts('admin-2')).toBeNull();
  });

  it('validates and upserts draft layout', async () => {
    const layout = buildValidLayout();
    mockWorkspaceModel.updateOne.mockResolvedValue({ acknowledged: true });

    const saved = await service.save('admin-1', layout);
    expect(saved).toEqual(layout);
    expect(mockWorkspaceModel.updateOne).toHaveBeenCalledWith(
      { owner: 'admin-1' },
      expect.any(Array),
      { upsert: true },
    );

    const invalidLayout: LayoutDto = {
      ...layout,
      active: randomUUID(),
    };
    await expect(service.save('admin-1', invalidLayout)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('publishes a board to an active manager and rejects missing manager or missing board', async () => {
    const boardId = randomUUID();
    const managerId = new Types.ObjectId();

    mockUserModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      }),
    });

    await expect(
      service.publish('admin-1', boardId, { recipient: 'ghost@naviport.com' }),
    ).rejects.toThrow(BadRequestException);

    mockUserModel.findOne.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue({ _id: managerId }),
      }),
    });
    mockWorkspaceModel.updateOne.mockResolvedValue({ matchedCount: 0 });

    await expect(
      service.publish('admin-1', boardId, { recipient: 'gerente@naviport.com' }),
    ).rejects.toThrow(NotFoundException);

    mockWorkspaceModel.updateOne.mockResolvedValue({ matchedCount: 1 });
    const published = await service.publish('admin-1', boardId, {
      recipient: 'gerente@naviport.com',
    });
    expect(published).toEqual({ id: boardId });
  });

  it('returns only boards assigned globally (*) or to the specific manager', async () => {
    const managerId = new Types.ObjectId().toHexString();
    const boardAll = { id: randomUUID(), name: 'Global' };
    const boardMine = { id: randomUUID(), name: 'Propio' };
    const boardOther = { id: randomUUID(), name: 'Otro' };

    mockWorkspaceModel.find.mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([
          {
            publications: [
              { recipientId: '*', board: boardAll },
              { recipientId: managerId, board: boardMine },
              { recipientId: 'other-manager', board: boardOther },
            ],
          },
        ]),
      }),
    });

    const assigned = await service.assigned(managerId);
    expect(assigned).toEqual([boardAll, boardMine]);
  });
});
