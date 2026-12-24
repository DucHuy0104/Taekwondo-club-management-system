import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Gender, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { StudentsService } from './students.service';

describe('StudentsService (UC-02, BR-04, BR-05, TC-01, TC-09, TC-11)', () => {
  let service: StudentsService;
  let prisma: {
    systemSetting: { findFirst: jest.Mock };
    beltRank: { findUnique: jest.Mock; findMany: jest.Mock };
    branch: { findMany: jest.Mock; findUnique: jest.Mock };
    student: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    enrollment: { findFirst: jest.Mock; updateMany: jest.Mock };
    waitingList: { updateMany: jest.Mock };
    studentSubscription: { updateMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Chủ CLB (Admin)',
    roles: [RoleCode.ADMIN],
    branchIds: ['branch-1'],
  };

  const instructorActor: AuthenticatedUser = {
    userId: 'inst-1',
    email: 'hlv@taekwondo.local',
    phone: null,
    fullName: 'Huấn luyện viên 1',
    roles: [RoleCode.INSTRUCTOR],
    branchIds: ['branch-1'],
  };

  const parentActor: AuthenticatedUser = {
    userId: 'parent-1',
    email: 'parent1@taekwondo.local',
    phone: null,
    fullName: 'Phụ huynh 1',
    roles: [RoleCode.PARENT],
    branchIds: ['branch-1'],
  };

  beforeEach(() => {
    prisma = {
      systemSetting: {
        findFirst: jest.fn().mockResolvedValue({
          key: 'min_independent_student_age',
          value: '16',
        }),
      },
      beltRank: {
        findUnique: jest.fn().mockResolvedValue({ id: 'belt-white' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      branch: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn().mockResolvedValue({ id: 'branch-1', status: 'active' }),
      },
      student: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      enrollment: {
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      waitingList: {
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      studentSubscription: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new StudentsService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('TC-01 / AC-02.1: blocks activating student under 16 without guardian consent (422 CONSENT_REQUIRED)', async () => {
    const childDob = new Date();
    childDob.setUTCFullYear(childDob.getUTCFullYear() - 10);

    await expect(
      service.create(
        {
          branchId: 'branch-1',
          fullName: 'Lê Minh B',
          dateOfBirth: childDob.toISOString().slice(0, 10),
          gender: Gender.male,
          status: StudentStatus.active,
          guardianConsentConfirmed: false,
        },
        adminActor,
      ),
    ).rejects.toThrow(UnprocessableEntityException);

    expect(prisma.student.create).not.toHaveBeenCalled();
  });

  it('AC-02.2: allows activating student aged exactly 16 without guardian consent and logs audit', async () => {
    const teenDob = new Date();
    teenDob.setUTCFullYear(teenDob.getUTCFullYear() - 16);
    teenDob.setUTCDate(teenDob.getUTCDate() - 1);

    prisma.student.create.mockResolvedValue({
      id: 'st-16',
      branchId: 'branch-1',
      studentCode: 'VS-20261222-ABCD',
      fullName: 'Trần Quốc C',
      dateOfBirth: teenDob,
      gender: Gender.male,
      consentGuardianAt: null,
      status: StudentStatus.active,
    });

    const created = await service.create(
      {
        branchId: 'branch-1',
        fullName: 'Trần Quốc C',
        dateOfBirth: teenDob.toISOString().slice(0, 10),
        gender: Gender.male,
        status: StudentStatus.active,
      },
      adminActor,
      '127.0.0.1',
    );

    expect(created.status).toBe(StudentStatus.active);
    expect(created.age).toBe(16);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'STUDENT_CREATED',
        entityType: 'student',
        entityId: 'st-16',
      }),
    );
  });

  it('TC-09: blocks Parent IDOR attempt to view another family student (403 SCOPE_FORBIDDEN)', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-other',
      branchId: 'branch-1',
      userId: null,
      dateOfBirth: new Date('2015-01-01'),
      familyAccount: {
        id: 'fam-other',
        userId: 'parent-2',
        guardianName: 'Phụ huynh 2',
        phone: '0909999999',
      },
    });

    await expect(service.findOne('st-other', parentActor)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('TC-11 / BR-05: archives student (soft-delete) instead of hard delete and writes audit log', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'branch-1',
      studentCode: 'VS-20261222-0001',
      status: StudentStatus.active,
    });
    prisma.student.update.mockResolvedValue({
      id: 'st-1',
      branchId: 'branch-1',
      studentCode: 'VS-20261222-0001',
      status: StudentStatus.archived,
    });

    const res = await service.archive('st-1', adminActor, '127.0.0.1');

    expect(res.status).toBe(StudentStatus.archived);
    expect(res.droppedEnrollmentsCount).toBe(1);
    expect(res.deactivatedSubscriptionsCount).toBe(1);
    expect(prisma.enrollment.updateMany).toHaveBeenCalled();
    expect(prisma.studentSubscription.updateMany).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'STUDENT_ARCHIVED',
        beforeData: { status: StudentStatus.active },
        afterData: expect.objectContaining({
          status: StudentStatus.archived,
          droppedEnrollmentsCount: 1,
          deactivatedSubscriptionsCount: 1,
        }),
      }),
    );
  });

  it('BR-07: blocks Instructor from viewing student not enrolled in assigned class (403 SCOPE_FORBIDDEN)', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-other-class',
      branchId: 'branch-1',
      userId: null,
      dateOfBirth: new Date('2014-01-01'),
      familyAccount: null,
    });
    prisma.enrollment.findFirst.mockResolvedValue(null);

    await expect(
      service.findOne('st-other-class', instructorActor),
    ).rejects.toThrow(ForbiddenException);
  });

  it('GAP-04: rejects archiving student directly via PATCH update() to enforce atomic archive transaction', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'branch-1',
      dateOfBirth: new Date('2010-01-01'),
      consentGuardianAt: new Date(),
      status: StudentStatus.active,
    });

    await expect(
      service.update('st-1', { status: StudentStatus.archived }, adminActor),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.student.update).not.toHaveBeenCalled();
  });

  it('GAP-03: computes full scoped student summary without 50-row pagination truncation', async () => {
    prisma.student.findMany.mockResolvedValue([
      {
        status: StudentStatus.active,
        currentBelt: { name: 'Đai Trắng (Cấp 10)', colorHex: '#F8FAFC' },
      },
      {
        status: StudentStatus.active,
        currentBelt: { name: 'Đai Trắng (Cấp 10)', colorHex: '#F8FAFC' },
      },
      {
        status: StudentStatus.on_hold,
        currentBelt: { name: 'Đai Vàng (Cấp 8)', colorHex: '#FACC15' },
      },
      {
        status: StudentStatus.archived,
        currentBelt: { name: 'Đai Đen (1 Dan)', colorHex: '#111827' },
      },
    ]);

    const summary = await service.getSummary(adminActor);

    expect(summary.total).toBe(4);
    expect(summary.active).toBe(2);
    expect(summary.onHold).toBe(1);
    expect(summary.archived).toBe(1);
    expect(summary.beltDistribution).toEqual([
      {
        name: 'Đai Trắng (Cấp 10)',
        colorHex: '#F8FAFC',
        count: 2,
        percent: 67,
      },
      {
        name: 'Đai Vàng (Cấp 8)',
        colorHex: '#FACC15',
        count: 1,
        percent: 33,
      },
    ]);
  });
});
