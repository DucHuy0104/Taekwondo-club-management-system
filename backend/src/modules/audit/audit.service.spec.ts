import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from './audit.service';

describe('AuditService (BR-06 append-only)', () => {
  let service: AuditService;
  let prisma: {
    auditLog: {
      create: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    service = new AuditService(prisma as unknown as PrismaService);
  });

  it('creates append-only audit log entry', async () => {
    prisma.auditLog.create.mockResolvedValue({ id: 'log-1' });

    const created = await service.log({
      actorId: 'admin-1',
      actorRole: 'ADMIN',
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: 'user-99',
      afterData: { roles: ['INSTRUCTOR'] },
      ipAddress: '127.0.0.1',
    });

    expect(created.id).toBe('log-1');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'USER_CREATED',
          entityType: 'user',
          entityId: 'user-99',
        }),
      }),
    );
  });

  it('lists audit logs with pagination and optional filters', async () => {
    prisma.auditLog.findMany.mockResolvedValue([{ id: 'log-1' }]);
    prisma.auditLog.count.mockResolvedValue(25);

    const res = await service.list({
      page: 2,
      pageSize: 10,
      entityType: 'user',
      action: 'AUTH_LOGIN',
    });

    expect(res.items).toHaveLength(1);
    expect(res.pagination).toEqual({
      page: 2,
      pageSize: 10,
      total: 25,
      totalPages: 3,
    });
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { entityType: 'user', action: 'AUTH_LOGIN' },
        skip: 10,
        take: 10,
      }),
    );
  });
});
