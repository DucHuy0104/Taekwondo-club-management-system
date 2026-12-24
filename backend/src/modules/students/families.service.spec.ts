import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { RecordStatus, StudentStatus, UserStatus } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CreateFamilyDto } from './dto/family.dto';
import { FamiliesService } from './families.service';

describe('FamiliesService (FR-06)', () => {
  let service: FamiliesService;
  let prisma: {
    branch: { findUnique: jest.Mock };
    user: { findFirst: jest.Mock; create: jest.Mock; update: jest.Mock };
    role: { findUnique: jest.Mock };
    student: { findMany: jest.Mock; updateMany: jest.Mock };
    familyAccount: {
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Chủ CLB',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  const BRANCH_1 = '11111111-1111-4111-8111-111111111111';
  const BRANCH_2 = '22222222-2222-4222-8222-222222222222';
  const STUDENT_1 = '33333333-3333-4333-8333-333333333333';
  const STUDENT_2 = '44444444-4444-4444-8444-444444444444';

  beforeEach(() => {
    prisma = {
      branch: {
        findUnique: jest.fn().mockResolvedValue({
          id: BRANCH_1,
          status: RecordStatus.active,
        }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'user-parent-1' }),
        update: jest.fn().mockResolvedValue({ id: 'user-parent-1' }),
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({ id: 'role-parent' }),
      },
      student: {
        findMany: jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      familyAccount: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'fam-1' }),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new FamiliesService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('creates PARENT user, FamilyAccount, links students atomically, and writes audit log', async () => {
    prisma.student.findMany.mockResolvedValue([
      { id: STUDENT_1, branchId: BRANCH_1, status: StudentStatus.active },
    ]);
    prisma.familyAccount.findUniqueOrThrow.mockResolvedValue({
      id: 'fam-1',
      branchId: BRANCH_1,
      guardianName: 'Nguyễn Văn Hùng',
      phone: '0901234567',
      email: 'hung@example.com',
      createdAt: new Date(),
      branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
      user: {
        id: 'user-parent-1',
        fullName: 'Nguyễn Văn Hùng',
        email: 'hung@example.com',
        phone: '0901234567',
        status: UserStatus.active,
      },
      students: [
        {
          id: STUDENT_1,
          studentCode: 'VS-001',
          fullName: 'Bé Khang',
          status: StudentStatus.active,
          dateOfBirth: new Date('2017-01-01'),
        },
      ],
    });

    const res = await service.create(
      {
        branchId: BRANCH_1,
        guardianName: 'Nguyễn Văn Hùng',
        phone: '0901234567',
        email: 'HUNG@example.com',
        password: 'Password@123',
        studentIds: [STUDENT_1],
      },
      adminActor,
      '127.0.0.1',
    );

    expect(res.family.id).toBe('fam-1');
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'hung@example.com',
          phone: '0901234567',
        }),
      }),
    );
    expect(prisma.student.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [STUDENT_1] } },
      data: { familyAccountId: 'fam-1' },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'FAMILY_ACCOUNT_CREATED',
        entityType: 'family_account',
        entityId: 'fam-1',
      }),
    );
  });

  it('rejects duplicate phone/email (409) and cross-branch or archived students (400)', async () => {
    prisma.user.findFirst.mockResolvedValueOnce({ id: 'existing-u' });
    await expect(
      service.create(
        {
          branchId: BRANCH_1,
          guardianName: 'Phụ huynh',
          phone: '0901234567',
          password: 'Password@123',
        },
        adminActor,
      ),
    ).rejects.toThrow(ConflictException);

    prisma.student.findMany.mockResolvedValueOnce([
      { id: STUDENT_1, branchId: BRANCH_2, status: StudentStatus.active },
    ]);
    await expect(
      service.create(
        {
          branchId: BRANCH_1,
          guardianName: 'Phụ huynh',
          phone: '0909999999',
          password: 'Password@123',
          studentIds: [STUDENT_1],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    prisma.student.findMany.mockResolvedValueOnce([
      { id: STUDENT_1, branchId: BRANCH_1, status: StudentStatus.archived },
    ]);
    await expect(
      service.create(
        {
          branchId: BRANCH_1,
          guardianName: 'Phụ huynh',
          phone: '0909999999',
          password: 'Password@123',
          studentIds: [STUDENT_1],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('updates family profile, syncs user status, replaces linked students, and writes audit log', async () => {
    prisma.familyAccount.findUnique.mockResolvedValue({
      id: 'fam-1',
      branchId: BRANCH_1,
      userId: 'user-parent-1',
      user: {
        id: 'user-parent-1',
        fullName: 'Cũ',
        email: null,
        phone: '0901234567',
        status: UserStatus.active,
      },
      students: [{ id: STUDENT_1 }],
    });
    prisma.student.findMany.mockResolvedValue([
      { id: STUDENT_2, branchId: BRANCH_1, status: StudentStatus.active },
    ]);
    prisma.familyAccount.findUniqueOrThrow.mockResolvedValue({
      id: 'fam-1',
      branchId: BRANCH_1,
      guardianName: 'Mới',
      phone: '0901234568',
      email: 'moi@example.com',
      createdAt: new Date(),
      branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
      user: {
        id: 'user-parent-1',
        fullName: 'Mới',
        email: 'moi@example.com',
        phone: '0901234568',
        status: UserStatus.locked,
      },
      students: [
        {
          id: STUDENT_2,
          studentCode: 'VS-002',
          fullName: 'Bé Ngọc',
          status: StudentStatus.active,
          dateOfBirth: new Date('2017-01-01'),
        },
      ],
    });

    const res = await service.update(
      'fam-1',
      {
        guardianName: 'Mới',
        phone: '0901234568',
        email: 'moi@example.com',
        status: UserStatus.locked,
        studentIds: [STUDENT_2],
      },
      adminActor,
    );

    expect(res.family.user.status).toBe(UserStatus.locked);
    expect(prisma.student.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        familyAccountId: 'fam-1',
        id: { notIn: [STUDENT_2] },
      },
      data: { familyAccountId: null },
    });
    expect(prisma.student.updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: { in: [STUDENT_2] } },
      data: { familyAccountId: 'fam-1' },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'FAMILY_ACCOUNT_UPDATED',
        entityId: 'fam-1',
      }),
    );
  });

  it('throws 404 FAMILY_NOT_FOUND when updating missing family account', async () => {
    prisma.familyAccount.findUnique.mockResolvedValue(null);
    await expect(
      service.update('missing', { guardianName: 'X' }, adminActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('BUG-09: floors decimal and clamps Infinity/NaN pagination bounds on list()', async () => {
    prisma.familyAccount.findMany.mockResolvedValue([]);
    prisma.familyAccount.count.mockResolvedValue(0);

    const resHigh = await service.list({ page: 999999, pageSize: 500 });
    expect(resHigh.pagination.page).toBe(10_000);
    expect(resHigh.pagination.pageSize).toBe(100);

    const resFloat = await service.list({ page: 2.9, pageSize: 15.7 });
    expect(resFloat.pagination.page).toBe(2);
    expect(resFloat.pagination.pageSize).toBe(15);

    const resInfinity = await service.list({
      page: Number.POSITIVE_INFINITY,
      pageSize: Number.NaN,
    });
    expect(resInfinity.pagination.page).toBe(1);
    expect(resInfinity.pagination.pageSize).toBe(20);
  });

  it('BUG-06: rejects whitespace-only guardianName/phone in CreateFamilyDto', async () => {
    const dto = plainToInstance(CreateFamilyDto, {
      branchId: BRANCH_1,
      guardianName: '    ',
      phone: '   ',
      password: 'Password@123',
    });
    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('guardianName');
    expect(props).toContain('phone');
  });
});
