import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  ClassStatus,
  EnrollmentStatus,
  RecordStatus,
  UserStatus,
  WaitingListStatus,
} from '@prisma/client';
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
    beltRank: { findUnique: jest.Mock };
    user: { findFirst: jest.Mock; update: jest.Mock };
    instructor: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    trainingClass: {
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
    };
    classSchedule: {
      deleteMany: jest.Mock;
      createMany: jest.Mock;
      findFirst: jest.Mock;
    };
    student: { findUnique: jest.Mock; findFirst: jest.Mock };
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
    classSession: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      createMany: jest.Mock;
      update: jest.Mock;
    };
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
      beltRank: {
        findUnique: jest.fn().mockResolvedValue({ id: 'belt-1' }),
      },
      user: {
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn().mockResolvedValue({ id: 'u-inst-1' }),
      },
      instructor: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      trainingClass: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
      },
      classSchedule: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 2 }),
        findFirst: jest.fn(),
      },
      student: { findUnique: jest.fn(), findFirst: jest.fn() },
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
        findUnique: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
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

  it('FR-09: updates instructor and linked user atomically, blocks duplicate phone (409), and writes INSTRUCTOR_UPDATED audit', async () => {
    prisma.instructor.findUnique.mockResolvedValue({
      id: 'inst-1',
      branchId: 'b-1',
      userId: 'u-inst-1',
      beltRankId: 'belt-1',
      status: RecordStatus.active,
      user: {
        id: 'u-inst-1',
        fullName: 'HLV Cũ',
        phone: '0900000002',
        status: UserStatus.active,
      },
    });
    prisma.user.findFirst.mockResolvedValueOnce({ id: 'other-user' });

    await expect(
      service.updateInstructor('inst-1', { phone: '0909999999' }, adminActor),
    ).rejects.toThrow(ConflictException);

    prisma.user.findFirst.mockResolvedValueOnce(null);
    prisma.instructor.update.mockResolvedValue({
      id: 'inst-1',
      branchId: 'b-1',
      beltRankId: 'belt-1',
      status: RecordStatus.inactive,
      branch: { id: 'b-1', code: 'CN-01', name: 'Cơ sở 1' },
      beltRank: { id: 'belt-1', code: 'BLACK_3DAN', name: 'Đai Đen 3 Đẳng', colorHex: '#000' },
      user: {
        id: 'u-inst-1',
        fullName: 'HLV Mới',
        email: 'hlv@taekwondo.local',
        phone: '0908888888',
        status: UserStatus.inactive,
      },
    });

    const res = await service.updateInstructor(
      'inst-1',
      {
        fullName: 'HLV Mới',
        phone: '0908888888',
        status: RecordStatus.inactive,
        certificates: ['HLV Quốc gia'],
      },
      adminActor,
      '127.0.0.1',
    );

    expect(res.instructor.status).toBe(RecordStatus.inactive);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u-inst-1' },
        data: expect.objectContaining({
          fullName: 'HLV Mới',
          phone: '0908888888',
          status: UserStatus.inactive,
        }),
      }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'INSTRUCTOR_UPDATED',
        entityType: 'instructor',
        entityId: 'inst-1',
      }),
    );
  });

  it('FR-10: replaces weekly schedules atomically, validates time range & instructor branch, and writes CLASS_SCHEDULES_UPDATED audit', async () => {
    await expect(
      service.replaceClassSchedules(
        'cls-1',
        {
          schedules: [
            {
              instructorId: 'inst-1',
              dayOfWeek: 2,
              startTime: '19:30',
              endTime: '18:00',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    prisma.trainingClass.findUnique.mockResolvedValue({
      id: 'cls-1',
      branchId: 'b-1',
      schedules: [{ id: 'old-1' }],
    });
    prisma.instructor.findMany.mockResolvedValueOnce([
      { id: 'inst-other-branch', branchId: 'b-2' },
    ]);

    await expect(
      service.replaceClassSchedules(
        'cls-1',
        {
          schedules: [
            {
              instructorId: 'inst-other-branch',
              dayOfWeek: 2,
              startTime: '17:30',
              endTime: '19:00',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow(BadRequestException);

    prisma.instructor.findMany.mockResolvedValueOnce([
      { id: 'inst-1', branchId: 'b-1' },
    ]);
    prisma.trainingClass.findUniqueOrThrow.mockResolvedValue({
      id: 'cls-1',
      code: 'CLS-TN-01',
      name: 'Lớp Thiếu Nhi',
      targetGroup: null,
      maxCapacity: 20,
      colorHex: '#2563EB',
      status: ClassStatus.active,
      branch: { id: 'b-1', code: 'CN-01', name: 'Cơ sở 1' },
      schedules: [
        {
          id: 'sc-new-1',
          dayOfWeek: 3,
          startTime: '17:30',
          endTime: '19:00',
          roomName: 'Phòng A2',
          instructorId: 'inst-1',
          instructor: { user: { id: 'u-inst-1', fullName: 'HLV Nam' } },
        },
      ],
      _count: { enrollments: 10, waitingLists: 0 },
      createdAt: new Date(),
    });

    const res = await service.replaceClassSchedules(
      'cls-1',
      {
        schedules: [
          {
            instructorId: 'inst-1',
            dayOfWeek: 3,
            startTime: '17:30',
            endTime: '19:00',
            roomName: 'Phòng A2',
          },
        ],
      },
      adminActor,
      '127.0.0.1',
    );

    expect(prisma.classSchedule.deleteMany).toHaveBeenCalledWith({
      where: { classId: 'cls-1' },
    });
    expect(prisma.classSchedule.createMany).toHaveBeenCalled();
    expect(res.class.schedules).toHaveLength(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CLASS_SCHEDULES_UPDATED',
        entityType: 'class',
        entityId: 'cls-1',
      }),
    );
  });

  it('BR-07 Portal: scopes listClasses and enforces IDOR 403 SCOPE_FORBIDDEN on listSessions for PARENT and STUDENT', async () => {
    const parentActor: AuthenticatedUser = {
      userId: 'parent-user-1',
      email: 'phuhuynh@taekwondo.local',
      phone: null,
      fullName: 'Phụ huynh',
      roles: [RoleCode.PARENT],
      branchIds: [],
    };
    const studentActor: AuthenticatedUser = {
      userId: 'student-user-1',
      email: 'hocvien@taekwondo.local',
      phone: null,
      fullName: 'Học viên',
      roles: [RoleCode.STUDENT],
      branchIds: [],
    };

    await service.listClasses(parentActor, {});
    expect(prisma.trainingClass.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            expect.objectContaining({
              enrollments: expect.objectContaining({
                some: expect.objectContaining({
                  status: EnrollmentStatus.active,
                  student: expect.objectContaining({
                    familyAccount: { userId: 'parent-user-1' },
                  }),
                }),
              }),
            }),
          ],
        },
      }),
    );

    await service.listClasses(studentActor, {});
    expect(prisma.trainingClass.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            expect.objectContaining({
              enrollments: expect.objectContaining({
                some: expect.objectContaining({
                  status: EnrollmentStatus.active,
                  student: expect.objectContaining({
                    userId: 'student-user-1',
                  }),
                }),
              }),
            }),
          ],
        },
      }),
    );

    // IDOR: PARENT cannot read sessions of class without own enrolled child
    prisma.enrollment.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.listSessions('cls-other', parentActor),
    ).rejects.toThrow(ForbiddenException);

    // IDOR: STUDENT cannot read sessions of class they are not enrolled in
    prisma.enrollment.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.listSessions('cls-other', studentActor),
    ).rejects.toThrow(ForbiddenException);

    // Allowed when enrolled
    prisma.enrollment.findFirst.mockResolvedValueOnce({ id: 'en-ok' });
    prisma.classSession.findMany.mockResolvedValueOnce([{ id: 'sess-1' }]);
    const allowed = await service.listSessions('cls-own', studentActor);
    expect(allowed.items).toHaveLength(1);
  });

  it('BUG-02: validates substituteInstructorId exists (404), same branch (400), and active user (400) in updateSession', async () => {
    prisma.classSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      status: 'scheduled',
      substituteInstructorId: null,
      trainingClass: { branchId: 'b-1' },
    });

    // 404 INSTRUCTOR_NOT_FOUND
    prisma.instructor.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateSession(
        'sess-1',
        { substituteInstructorId: 'inst-missing' },
        adminActor,
      ),
    ).rejects.toThrow(NotFoundException);

    // 400 BRANCH_MISMATCH
    prisma.instructor.findUnique.mockResolvedValueOnce({
      id: 'inst-b2',
      branchId: 'b-2',
      status: RecordStatus.active,
      user: { status: UserStatus.active },
    });
    try {
      await service.updateSession(
        'sess-1',
        { substituteInstructorId: 'inst-b2' },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'BRANCH_MISMATCH' }),
      );
    }

    // 400 INSTRUCTOR_INACTIVE
    prisma.instructor.findUnique.mockResolvedValueOnce({
      id: 'inst-inactive',
      branchId: 'b-1',
      status: RecordStatus.active,
      user: { status: UserStatus.locked },
    });
    try {
      await service.updateSession(
        'sess-1',
        { substituteInstructorId: 'inst-inactive' },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'INSTRUCTOR_INACTIVE' }),
      );
    }

    // Valid active same-branch substitute instructor succeeds
    prisma.instructor.findUnique.mockResolvedValueOnce({
      id: 'inst-ok',
      branchId: 'b-1',
      status: RecordStatus.active,
      user: { status: UserStatus.active },
    });
    prisma.classSession.update.mockResolvedValueOnce({
      id: 'sess-1',
      status: 'scheduled',
      substituteInstructorId: 'inst-ok',
    });

    const updated = await service.updateSession(
      'sess-1',
      { substituteInstructorId: 'inst-ok' },
      adminActor,
    );
    expect(updated.substituteInstructorId).toBe('inst-ok');
  });

  it('BUG-03: filters GET /classes by studentId with IDOR guard (403) and returns scoped enrolledStudentIds', async () => {
    const parentActor: AuthenticatedUser = {
      userId: 'parent-user-1',
      email: 'phuhuynh@taekwondo.local',
      phone: null,
      fullName: 'Phụ huynh',
      roles: [RoleCode.PARENT],
      branchIds: [],
    };
    const childId = '40000000-0000-4000-8000-000000000001';
    const strangerId = '40000000-0000-4000-8000-000000000099';

    // IDOR: parent requesting another family's studentId -> 403 SCOPE_FORBIDDEN
    prisma.student.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.listClasses(parentActor, { studentId: strangerId }),
    ).rejects.toThrow(ForbiddenException);

    // Own child -> filters & returns scoped enrolledStudentIds
    prisma.student.findFirst.mockResolvedValueOnce({ id: childId });
    prisma.trainingClass.findMany.mockResolvedValueOnce([
      {
        id: 'cls-1',
        code: 'CLS-TN-01',
        name: 'Thiếu Nhi',
        targetGroup: null,
        maxCapacity: 20,
        colorHex: '#2563EB',
        status: ClassStatus.active,
        branch: { id: 'b-1', code: 'CN-01', name: 'Cơ sở 1' },
        schedules: [],
        enrollments: [{ studentId: childId }],
        _count: { enrollments: 20, waitingLists: 0 },
        createdAt: new Date(),
      },
    ]);

    const res = await service.listClasses(parentActor, { studentId: childId });
    expect(res.items).toHaveLength(1);
    expect(res.items[0].enrolledStudentIds).toEqual([childId]);
  });
});
