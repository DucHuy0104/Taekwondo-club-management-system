import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ClassStatus, EnrollmentStatus, WaitingListStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { ClassesService } from './classes.service';

describe('ClassesService (UC-03, FR-10..12, BR-06, BR-09, TC-13, TC-14)', () => {
  let service: ClassesService;
  let prisma: {
    branch: { findUnique: jest.Mock };
    instructor: { findMany: jest.Mock };
    trainingClass: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
    student: { findUnique: jest.Mock };
    enrollment: {
      findFirst: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    waitingList: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    classTransferHistory: { create: jest.Mock };
    classSession: { findMany: jest.Mock; createMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Admin CLB',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  beforeEach(() => {
    prisma = {
      branch: {
        findUnique: jest.fn().mockResolvedValue({ id: 'b-1', status: 'active' }),
      },
      instructor: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      trainingClass: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      student: { findUnique: jest.fn() },
      enrollment: {
        findFirst: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      waitingList: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      classTransferHistory: { create: jest.fn() },
      classSession: {
        findMany: jest.fn(),
        createMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new ClassesService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('rejects class creation when schedule startTime >= endTime', async () => {
    await expect(
      service.createClass(
        {
          branchId: 'b-1',
          name: 'Lớp Lỗi Giờ',
          maxCapacity: 20,
          schedules: [
            {
              instructorId: 'inst-1',
              dayOfWeek: 2,
              startTime: '19:00',
              endTime: '17:30',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('CR-02 / BR-09: enrolls student directly regardless of current class headcount (unlimited capacity)', async () => {
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-1',
      branchId: 'branch-1',
      maxCapacity: 0,
      status: ClassStatus.open,
    });
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-21',
      branchId: 'branch-1',
      status: 'active',
    });
    prisma.enrollment.findFirst.mockResolvedValue(null);
    prisma.enrollment.create.mockResolvedValue({
      id: 'en-21',
      status: EnrollmentStatus.active,
      student: { id: 'st-21', studentCode: 'VS-021', fullName: 'Phạm Anh D' },
    });

    const res = await service.enrollStudent(
      'cls-1',
      { studentId: 'st-21' },
      adminActor,
      '127.0.0.1',
    );

    expect(res.outcome).toBe('enrolled');
    expect(prisma.waitingList.create).not.toHaveBeenCalled();
    expect(prisma.enrollment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          classId: 'cls-1',
          studentId: 'st-21',
          status: EnrollmentStatus.active,
        }),
      }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STUDENT_ENROLLED' }),
    );
  });

  it('TC-13 / BR-09 / CR-02: puts student into Waiting List when limited class (maxCapacity > 0) is full', async () => {
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-limited',
      branchId: 'branch-1',
      maxCapacity: 20,
      status: ClassStatus.open,
    });
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-22',
      branchId: 'branch-1',
      status: 'active',
    });
    prisma.enrollment.findFirst.mockResolvedValue(null);
    prisma.enrollment.count.mockResolvedValue(20);
    prisma.waitingList.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ priorityOrder: 1 });
    prisma.waitingList.create.mockResolvedValue({
      id: 'wl-2',
      priorityOrder: 2,
      status: WaitingListStatus.waiting,
      student: { id: 'st-22', studentCode: 'VS-022', fullName: 'Lê Văn E' },
    });

    const res = await service.enrollStudent(
      'cls-limited',
      { studentId: 'st-22' },
      adminActor,
      '127.0.0.1',
    );

    expect(res.outcome).toBe('waitlisted');
    expect(prisma.waitingList.create).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STUDENT_WAITLISTED' }),
    );
  });

  it('blocks duplicate active enrollment in same class with 409 ALREADY_ENROLLED', async () => {
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-1',
      branchId: 'branch-1',
      status: ClassStatus.open,
      maxCapacity: 20,
    });
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'branch-1',
      status: 'active',
    });
    prisma.enrollment.findFirst.mockResolvedValue({ id: 'en-1', status: EnrollmentStatus.active });

    await expect(
      service.enrollStudent('cls-1', { studentId: 'st-1' }, adminActor),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks enrolling into a closed/paused class (QA state guard)', async () => {
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-closed',
      branchId: 'branch-1',
      status: ClassStatus.closed,
      maxCapacity: 20,
    });
    prisma.student.findUnique.mockResolvedValue({
      id: 'st-1',
      branchId: 'branch-1',
      status: 'active',
    });

    await expect(
      service.enrollStudent('cls-closed', { studentId: 'st-1' }, adminActor),
    ).rejects.toThrow(BadRequestException);
  });

  it('TC-14 / BR-06: transfers student between classes and records append-only transfer history', async () => {
    prisma.trainingClass.findUnique
      .mockResolvedValueOnce({
        id: 'cls-1',
        branchId: 'branch-1',
        status: ClassStatus.open,
        maxCapacity: 20,
      })
      .mockResolvedValueOnce({
        id: 'cls-2',
        branchId: 'branch-1',
        status: ClassStatus.open,
        maxCapacity: 20,
      });
    prisma.enrollment.findFirst
      .mockResolvedValueOnce({
        id: 'en-old',
        classId: 'cls-1',
        studentId: 'st-1',
        status: EnrollmentStatus.active,
      })
      .mockResolvedValueOnce(null);
    prisma.enrollment.count.mockResolvedValue(5);
    prisma.enrollment.update.mockResolvedValue({ id: 'en-old', status: EnrollmentStatus.transferred });
    prisma.enrollment.create.mockResolvedValue({ id: 'en-new', status: EnrollmentStatus.active });
    prisma.classTransferHistory.create.mockResolvedValue({
      id: 'tr-1',
      studentId: 'st-1',
      fromClassId: 'cls-1',
      toClassId: 'cls-2',
    });

    const res = await service.transferStudent(
      {
        studentId: 'st-1',
        fromClassId: 'cls-1',
        toClassId: 'cls-2',
        reason: 'Đổi giờ học',
      },
      adminActor,
      '127.0.0.1',
    );

    expect(res.transfer.id).toBe('tr-1');
    expect(prisma.enrollment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: EnrollmentStatus.transferred },
      }),
    );
    expect(prisma.classTransferHistory.create).toHaveBeenCalled();
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STUDENT_TRANSFERRED' }),
    );
  });

  it('FR-11: generates non-duplicate class sessions matching weekly schedules', async () => {
    // 2026-12-21 is Monday (dayOfWeek = 1), 2026-12-22 is Tuesday (dayOfWeek = 2)
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-1',
      schedules: [
        {
          dayOfWeek: 2,
          startTime: '17:30',
          endTime: '19:00',
          instructorId: 'inst-1',
        },
      ],
    });
    prisma.classSession.findMany.mockResolvedValue([]);
    prisma.classSession.createMany.mockResolvedValue({ count: 2 });

    const res = await service.generateSessions(
      'cls-1',
      { fromDate: '2026-12-21', toDate: '2026-12-30' },
      adminActor,
    );

    expect(res.createdCount).toBe(2); // Dec 22 and Dec 29
    expect(prisma.classSession.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({ classId: 'cls-1', startTime: '17:30' }),
        ]),
      }),
    );
  });

  it('GAP-06: blocks transferring student across two different branches (400 BRANCH_MISMATCH)', async () => {
    prisma.trainingClass.findUnique
      .mockResolvedValueOnce({
        id: 'cls-b1',
        branchId: 'branch-1',
        status: ClassStatus.open,
        maxCapacity: 20,
      })
      .mockResolvedValueOnce({
        id: 'cls-b2',
        branchId: 'branch-2',
        status: ClassStatus.open,
        maxCapacity: 20,
      });

    await expect(
      service.transferStudent(
        {
          studentId: 'st-1',
          fromClassId: 'cls-b1',
          toClassId: 'cls-b2',
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('GAP-06: blocks promoting an archived student from waiting list', async () => {
    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-1',
      branchId: 'branch-1',
      status: ClassStatus.open,
      maxCapacity: 20,
    });
    prisma.waitingList.findFirst.mockResolvedValue({
      id: 'wl-1',
      classId: 'cls-1',
      studentId: 'st-archived',
      status: WaitingListStatus.waiting,
      student: {
        id: 'st-archived',
        status: 'archived',
        branchId: 'branch-1',
      },
    });

    await expect(
      service.promoteFromWaitingList('cls-1', 'wl-1', adminActor),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.enrollment.create).not.toHaveBeenCalled();
  });

  it('GAP-06: blocks creating a class with an instructor from a different branch', async () => {
    prisma.branch.findUnique.mockResolvedValue({ id: 'b-1', status: 'active' });
    prisma.instructor.findMany.mockResolvedValue([
      { id: 'inst-b2', branchId: 'b-2' },
    ]);

    await expect(
      service.createClass(
        {
          branchId: 'b-1',
          name: 'Lớp Chéo Chi Nhánh',
          schedules: [
            {
              instructorId: 'inst-b2',
              dayOfWeek: 2,
              startTime: '17:30',
              endTime: '19:00',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
