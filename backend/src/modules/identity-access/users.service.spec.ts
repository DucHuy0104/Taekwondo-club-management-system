import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RoleCode } from './constants/roles.enum';
import { UsersService } from './users.service';

describe('UsersService (FR-02, BR-06)', () => {
  let service: UsersService;
  let prisma: {
    user: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    role: { findMany: jest.Mock };
    userRole: { deleteMany: jest.Mock; createMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: '0900000001',
    fullName: 'Admin CLB',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  beforeEach(() => {
    prisma = {
      user: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      role: { findMany: jest.fn() },
      userRole: { deleteMany: jest.fn(), createMany: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new UsersService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('throws 400 IDENTIFIER_REQUIRED when both email and phone are missing', async () => {
    await expect(
      service.create(
        {
          fullName: 'HLV A',
          password: 'Password@123',
          roles: [RoleCode.INSTRUCTOR],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws 409 USER_ALREADY_EXISTS on duplicate email/phone', async () => {
    prisma.user.findFirst.mockResolvedValue({ id: 'existing-1' });

    await expect(
      service.create(
        {
          fullName: 'HLV A',
          email: 'hlv@taekwondo.local',
          password: 'Password@123',
          roles: [RoleCode.INSTRUCTOR],
        },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('creates user with bcrypt hash, assigns roles, and writes USER_CREATED audit log', async () => {
    prisma.user.findFirst.mockResolvedValue(null);
    prisma.role.findMany.mockResolvedValue([
      { id: 'role-inst', code: RoleCode.INSTRUCTOR },
    ]);
    prisma.user.create.mockResolvedValue({
      id: 'new-user-1',
      fullName: 'HLV A',
      email: 'hlv@taekwondo.local',
      phone: null,
      status: UserStatus.active,
      createdAt: new Date(),
    });

    const result = await service.create(
      {
        fullName: 'HLV A',
        email: 'HLV@taekwondo.local',
        password: 'Password@123',
        roles: [RoleCode.INSTRUCTOR],
      },
      adminActor,
      '127.0.0.1',
    );

    expect(result.id).toBe('new-user-1');
    expect(result.roles).toEqual([RoleCode.INSTRUCTOR]);
    const createCall = prisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('hlv@taekwondo.local');
    expect(createCall.data.passwordHash).not.toBe('Password@123');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: adminActor.userId,
        action: 'USER_CREATED',
        entityId: 'new-user-1',
      }),
    );
  });

  it('updates user status & roles in transaction and writes before/after audit log', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      fullName: 'Phụ huynh A',
      status: UserStatus.active,
      userRoles: [{ role: { code: RoleCode.PARENT } }],
    });
    prisma.role.findMany.mockResolvedValue([
      { id: 'role-inst', code: RoleCode.INSTRUCTOR },
    ]);
    prisma.user.update.mockResolvedValue({
      id: 'user-2',
      fullName: 'Phụ huynh A',
      email: 'parent@taekwondo.local',
      phone: null,
      status: UserStatus.locked,
      updatedAt: new Date(),
    });

    const updated = await service.update(
      'user-2',
      { status: UserStatus.locked, roles: [RoleCode.INSTRUCTOR] },
      adminActor,
      '127.0.0.1',
    );

    expect(updated.status).toBe(UserStatus.locked);
    expect(prisma.userRole.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-2' },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_UPDATED',
        beforeData: expect.objectContaining({
          status: UserStatus.active,
          roles: [RoleCode.PARENT],
        }),
        afterData: expect.objectContaining({
          status: UserStatus.locked,
          roles: [RoleCode.INSTRUCTOR],
        }),
      }),
    );
  });

  it('throws 404 USER_NOT_FOUND when updating missing user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.update('missing-id', { status: UserStatus.locked }, adminActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('GAP-06: safely defaults invalid/NaN pagination params in list()', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    const res = await service.list(Number('abc'), Number('xyz'));

    expect(res.pagination).toEqual({
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 20 }),
    );
  });
});
