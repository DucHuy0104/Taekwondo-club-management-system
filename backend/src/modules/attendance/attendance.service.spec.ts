import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  NotificationChannel,
  NotificationStatus,
  SessionStatus,
  StudentStatus,
} from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import {
  AttendanceService,
  getTodayVnDateKey,
} from './attendance.service';
import { SaveSessionAttendanceDto } from './dto/attendance.dto';
import { calculateConsecutiveAbsences } from './utils/absence-streak.util';

describe('calculateConsecutiveAbsences (BR-01, OQ-13)', () => {
  it('counts latest unexcused absences and returns streakStartSessionId + lastAbsentDate', () => {
    const result = calculateConsecutiveAbsences(
      [
        {
          sessionId: 'sess-3',
          sessionDate: new Date('2026-12-20T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
        {
          sessionId: 'sess-2',
          sessionDate: new Date('2026-12-18T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
        {
          sessionId: 'sess-1',
          sessionDate: new Date('2026-12-16T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
        {
          sessionId: 'sess-0',
          sessionDate: new Date('2026-12-14T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.present,
        },
      ],
      'unexcused_only',
    );

    expect(result).toEqual({
      count: 3,
      streakStartSessionId: 'sess-1',
      lastAbsentDate: new Date('2026-12-20T00:00:00.000Z'),
    });
  });

  it('AC-04.2: breaks streak on absent_excused in unexcused_only mode, counts it in all_absences mode', () => {
    const records = [
      {
        sessionId: 'sess-3',
        sessionDate: new Date('2026-12-20T00:00:00.000Z'),
        sessionStatus: SessionStatus.completed,
        attendanceStatus: AttendanceStatus.absent_excused,
      },
      {
        sessionId: 'sess-2',
        sessionDate: new Date('2026-12-18T00:00:00.000Z'),
        sessionStatus: SessionStatus.completed,
        attendanceStatus: AttendanceStatus.absent_unexcused,
      },
      {
        sessionId: 'sess-1',
        sessionDate: new Date('2026-12-16T00:00:00.000Z'),
        sessionStatus: SessionStatus.completed,
        attendanceStatus: AttendanceStatus.absent_unexcused,
      },
    ];

    expect(calculateConsecutiveAbsences(records, 'unexcused_only')).toEqual({
      count: 0,
      streakStartSessionId: null,
      lastAbsentDate: null,
    });

    expect(calculateConsecutiveAbsences(records, 'all_absences')).toEqual({
      count: 3,
      streakStartSessionId: 'sess-1',
      lastAbsentDate: new Date('2026-12-20T00:00:00.000Z'),
    });
  });

  it('OQ-13: skips cancelled_by_club sessions in the middle without breaking or inflating streak', () => {
    const result = calculateConsecutiveAbsences(
      [
        {
          sessionId: 'sess-4',
          sessionDate: new Date('2026-12-22T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
        {
          sessionId: 'sess-cancelled',
          sessionDate: new Date('2026-12-20T00:00:00.000Z'),
          sessionStatus: SessionStatus.cancelled_by_club,
          attendanceStatus: AttendanceStatus.present,
        },
        {
          sessionId: 'sess-2',
          sessionDate: new Date('2026-12-18T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
        {
          sessionId: 'sess-1',
          sessionDate: new Date('2026-12-16T00:00:00.000Z'),
          sessionStatus: SessionStatus.completed,
          attendanceStatus: AttendanceStatus.absent_unexcused,
        },
      ],
      'unexcused_only',
    );

    expect(result).toEqual({
      count: 3,
      streakStartSessionId: 'sess-1',
      lastAbsentDate: new Date('2026-12-22T00:00:00.000Z'),
    });
  });
});

describe('AttendanceService (FR-13, FR-14, UC-04, BR-01, BR-07, BR-10, OQ-13)', () => {
  let service: AttendanceService;
  let prisma: {
    classSession: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    enrollment: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
    };
    attendance: {
      findMany: jest.Mock;
      upsert: jest.Mock;
      count: jest.Mock;
    };
    student: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    systemSetting: {
      findMany: jest.Mock;
    };
    notification: {
      findMany: jest.Mock;
      create: jest.Mock;
    };
    auditLog: {
      findMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: '11111111-1111-4111-8111-111111111111',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Chủ CLB',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  const instructorActor: AuthenticatedUser = {
    userId: '22222222-2222-4222-8222-222222222222',
    email: 'hlv@taekwondo.local',
    phone: null,
    fullName: 'HLV Nam',
    roles: [RoleCode.INSTRUCTOR],
    branchIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
  };

  const otherInstructorActor: AuthenticatedUser = {
    userId: '33333333-3333-4333-8333-333333333333',
    email: 'hlv2@taekwondo.local',
    phone: null,
    fullName: 'HLV Khác',
    roles: [RoleCode.INSTRUCTOR],
    branchIds: ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],
  };

  const parentActor: AuthenticatedUser = {
    userId: '44444444-4444-4444-8444-444444444444',
    email: 'parent1@taekwondo.local',
    phone: '0901111111',
    fullName: 'Phụ huynh 1',
    roles: [RoleCode.PARENT],
    branchIds: [],
  };

  const otherParentActor: AuthenticatedUser = {
    userId: '55555555-5555-4555-8555-555555555555',
    email: 'parent2@taekwondo.local',
    phone: '0902222222',
    fullName: 'Phụ huynh 2',
    roles: [RoleCode.PARENT],
    branchIds: [],
  };

  const studentActor: AuthenticatedUser = {
    userId: '66666666-6666-4666-8666-666666666666',
    email: 'student1@taekwondo.local',
    phone: '0903333333',
    fullName: 'Học viên 1',
    roles: [RoleCode.STUDENT],
    branchIds: [],
  };

  const otherStudentActor: AuthenticatedUser = {
    userId: '77777777-7777-4777-8777-777777777777',
    email: 'student2@taekwondo.local',
    phone: '0904444444',
    fullName: 'Học viên 2',
    roles: [RoleCode.STUDENT],
    branchIds: [],
  };

  const SESSION_1 = '10000000-0000-4000-8000-000000000001';
  const SESSION_2 = '10000000-0000-4000-8000-000000000002';
  const SESSION_3 = '10000000-0000-4000-8000-000000000003';
  const SESSION_CANCELLED = '10000000-0000-4000-8000-000000000004';
  const CLASS_1 = '20000000-0000-4000-8000-000000000001';
  const BRANCH_1 = '30000000-0000-4000-8000-000000000001';
  const STUDENT_1 = '40000000-0000-4000-8000-000000000001';
  const STUDENT_2 = '40000000-0000-4000-8000-000000000002';

  const makeSessionRecord = (overrides: Record<string, unknown> = {}) => ({
    id: SESSION_3,
    classId: CLASS_1,
    sessionDate: new Date(`${getTodayVnDateKey()}T00:00:00.000Z`),
    startTime: '17:30',
    endTime: '19:00',
    status: SessionStatus.scheduled,
    trainingClass: {
      id: CLASS_1,
      branchId: BRANCH_1,
      code: 'CLS-01',
      name: 'Thiếu nhi cơ bản',
      colorHex: '#2563EB',
      branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
      schedules: [{ instructor: { userId: instructorActor.userId } }],
    },
    instructor: {
      userId: instructorActor.userId,
      user: { id: instructorActor.userId, fullName: instructorActor.fullName },
    },
    substituteInstructor: null,
    ...overrides,
  });

  beforeEach(() => {
    prisma = {
      classSession: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        update: jest.fn().mockResolvedValue({ status: SessionStatus.completed }),
      },
      enrollment: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
      },
      attendance: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn().mockResolvedValue({ id: 'att-1' }),
        count: jest.fn().mockResolvedValue(0),
      },
      student: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
      },
      systemSetting: {
        findMany: jest.fn().mockResolvedValue([
          { branchId: null, key: 'absence_alert_threshold', value: '3' },
          {
            branchId: null,
            key: 'absence_count_mode',
            value: 'unexcused_only',
          },
        ]),
      },
      notification: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
      },
      auditLog: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new AttendanceService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('AC-04.1 / BR-01: triggers exactly 1 Notification + ABSENCE_ALERT_TRIGGERED AuditLog on 3 consecutive unexcused absences and stays idempotent on re-save', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany
      // 1st call: existing attendances in current session (for enrollment validation)
      .mockResolvedValueOnce([])
      // 2nd call: batch history for streak computation
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);
    prisma.student.findMany.mockResolvedValue([
      {
        id: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        userId: null,
        familyAccount: { userId: parentActor.userId },
      },
    ]);

    const firstRes = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          {
            studentId: STUDENT_1,
            status: AttendanceStatus.absent_unexcused,
            trainingNote: 'Vắng không báo trước',
          },
        ],
      },
      instructorActor,
      '127.0.0.1',
    );

    const expectedDedupeKey = `absence_alert:${STUDENT_1}:${SESSION_1}`;
    expect(firstRes.sessionStatus).toBe(SessionStatus.completed);
    expect(firstRes.savedCount).toBe(1);
    expect(firstRes.triggeredAlerts).toEqual([
      {
        studentId: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        consecutiveAbsenceCount: 3,
        threshold: 3,
        dedupeKey: expectedDedupeKey,
      },
    ]);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        recipientUserId: parentActor.userId,
        channel: NotificationChannel.in_app,
        eventType: 'CONSECUTIVE_ABSENCE_ALERT',
        dedupeKey: expectedDedupeKey,
        status: NotificationStatus.queued,
      },
    });
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ABSENCE_ALERT_TRIGGERED',
        entityType: 'student',
        entityId: STUDENT_1,
        afterData: expect.objectContaining({
          sessionId: SESSION_3,
          streakCount: 3,
          threshold: 3,
          countMode: 'unexcused_only',
          streakStartSessionId: SESSION_1,
          dedupeKey: expectedDedupeKey,
        }),
      }),
    );
    // Ensure child PII (fullName) is NOT logged inside audit afterData
    const alertAuditCall = auditService.log.mock.calls.find(
      (call) => call[0].action === 'ABSENCE_ALERT_TRIGGERED',
    );
    expect(JSON.stringify(alertAuditCall?.[0].afterData)).not.toContain(
      'Bé Minh An',
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ATTENDANCE_RECORDED',
        entityType: 'class_session',
        entityId: SESSION_3,
        afterData: {
          classId: CLASS_1,
          savedCount: 1,
          triggeredAlertsCount: 1,
        },
      }),
    );

    // Second save on the same streak: dedupeKey already exists -> idempotent, NO duplicate notification/alert audit
    prisma.notification.create.mockClear();
    auditService.log.mockClear();
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({ status: SessionStatus.completed }),
    );
    prisma.notification.findMany.mockResolvedValue([
      { dedupeKey: expectedDedupeKey },
    ]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([{ studentId: STUDENT_1 }])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);

    const secondRes = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          {
            studentId: STUDENT_1,
            status: AttendanceStatus.absent_unexcused,
            trainingNote: 'Cập nhật ghi chú',
          },
        ],
      },
      instructorActor,
    );

    expect(secondRes.triggeredAlerts).toEqual([]);
    expect(prisma.notification.create).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ABSENCE_ALERT_TRIGGERED' }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_RECORDED' }),
    );
  });

  it('AC-04.2 / BR-01: does not alert when 3rd absence is absent_excused in unexcused_only mode, but DOES alert in all_absences mode', async () => {
    const mockHistory = [
      {
        studentId: STUDENT_1,
        sessionId: SESSION_3,
        status: AttendanceStatus.absent_excused,
        session: {
          sessionDate: new Date('2026-12-22T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
      {
        studentId: STUDENT_1,
        sessionId: SESSION_2,
        status: AttendanceStatus.absent_unexcused,
        session: {
          sessionDate: new Date('2026-12-20T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
      {
        studentId: STUDENT_1,
        sessionId: SESSION_1,
        status: AttendanceStatus.absent_unexcused,
        session: {
          sessionDate: new Date('2026-12-18T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
    ];

    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.student.findMany.mockResolvedValue([
      {
        id: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        userId: null,
        familyAccount: null, // fallback to actor.userId
      },
    ]);

    // Case A: unexcused_only -> NO alert
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(mockHistory);

    const resUnexcusedOnly = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          { studentId: STUDENT_1, status: AttendanceStatus.absent_excused },
        ],
      },
      instructorActor,
    );
    expect(resUnexcusedOnly.triggeredAlerts).toHaveLength(0);
    expect(prisma.notification.create).not.toHaveBeenCalled();

    // Case B: branch overrides absence_count_mode = all_absences -> ALERT triggered
    prisma.systemSetting.findMany.mockResolvedValue([
      { branchId: null, key: 'absence_alert_threshold', value: '3' },
      { branchId: null, key: 'absence_count_mode', value: 'unexcused_only' },
      { branchId: BRANCH_1, key: 'absence_count_mode', value: 'all_absences' },
    ]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(mockHistory);

    const resAllAbsences = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          { studentId: STUDENT_1, status: AttendanceStatus.absent_excused },
        ],
      },
      instructorActor,
    );

    expect(resAllAbsences.triggeredAlerts).toHaveLength(1);
    expect(resAllAbsences.triggeredAlerts[0].consecutiveAbsenceCount).toBe(3);
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        recipientUserId: instructorActor.userId,
        dedupeKey: `absence_alert:${STUDENT_1}:${SESSION_1}`,
      }),
    });
  });

  it('OQ-13: ignores cancelled_by_club session in between when evaluating consecutive absence alert', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_CANCELLED,
          status: AttendanceStatus.present,
          session: {
            sessionDate: new Date('2026-12-21T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.cancelled_by_club,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);
    prisma.student.findMany.mockResolvedValue([
      {
        id: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        userId: null,
        familyAccount: { userId: parentActor.userId },
      },
    ]);

    const res = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          { studentId: STUDENT_1, status: AttendanceStatus.absent_unexcused },
        ],
      },
      instructorActor,
    );

    expect(res.triggeredAlerts).toHaveLength(1);
    expect(res.triggeredAlerts[0]).toEqual(
      expect.objectContaining({
        consecutiveAbsenceCount: 3,
        dedupeKey: `absence_alert:${STUDENT_1}:${SESSION_1}`,
      }),
    );
  });

  it('BR-10: blocks attendance marking on cancelled_by_club session with 400 SESSION_CANCELLED and user-friendly Vietnamese message', async () => {
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({ status: SessionStatus.cancelled_by_club }),
    );

    try {
      await service.saveSessionRecords(
        SESSION_3,
        {
          records: [{ studentId: STUDENT_1, status: AttendanceStatus.present }],
        },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as {
        code: string;
        message: string;
      };
      expect(body.code).toBe('SESSION_CANCELLED');
      expect(body.message).not.toMatch(/BR-\d+/);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('BR-10: blocks marking a student who is not enrolled in the class with 400 STUDENT_NOT_ENROLLED_IN_CLASS', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany.mockResolvedValue([]);

    try {
      await service.saveSessionRecords(
        SESSION_3,
        {
          records: [
            { studentId: STUDENT_1, status: AttendanceStatus.present },
            { studentId: STUDENT_2, status: AttendanceStatus.present },
          ],
        },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as {
        code: string;
      };
      expect(body.code).toBe('STUDENT_NOT_ENROLLED_IN_CLASS');
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects duplicate studentId in payload with 400 DUPLICATE_STUDENT_IN_PAYLOAD', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());

    try {
      await service.saveSessionRecords(
        SESSION_3,
        {
          records: [
            { studentId: STUDENT_1, status: AttendanceStatus.present },
            { studentId: STUDENT_1, status: AttendanceStatus.late },
          ],
        },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as {
        code: string;
      };
      expect(body.code).toBe('DUPLICATE_STUDENT_IN_PAYLOAD');
    }
  });

  it('BR-07: blocks unassigned INSTRUCTOR from viewing or marking session (403 SCOPE_FORBIDDEN) while allowing substitute instructor', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());

    await expect(
      service.getSessionDetail(SESSION_3, otherInstructorActor),
    ).rejects.toThrow(ForbiddenException);

    try {
      await service.saveSessionRecords(
        SESSION_3,
        {
          records: [{ studentId: STUDENT_1, status: AttendanceStatus.present }],
        },
        otherInstructorActor,
      );
      fail('Expected ForbiddenException');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      const body = (err as ForbiddenException).getResponse() as {
        code: string;
      };
      expect(body.code).toBe('SCOPE_FORBIDDEN');
    }

    // Substitute instructor IS allowed
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({
        substituteInstructor: {
          userId: otherInstructorActor.userId,
          user: {
            id: otherInstructorActor.userId,
            fullName: otherInstructorActor.fullName,
          },
        },
      }),
    );
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.attendance.findMany.mockResolvedValue([]);

    const detail = await service.getSessionDetail(
      SESSION_3,
      otherInstructorActor,
    );
    expect(detail.session.substituteInstructorName).toBe(
      otherInstructorActor.fullName,
    );
  });

  it('BR-07 IDOR: blocks PARENT from viewing attendance history of another family child (403 SCOPE_FORBIDDEN) and allows own child', async () => {
    prisma.student.findUnique.mockResolvedValue({
      id: STUDENT_1,
      branchId: BRANCH_1,
      studentCode: 'VS-001',
      fullName: 'Bé Minh An',
      status: StudentStatus.active,
      userId: null,
      branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
      currentBelt: {
        id: 'belt-1',
        code: 'WHITE',
        name: 'Đai Trắng',
        colorHex: '#F8FAFC',
      },
      familyAccount: { id: 'fam-1', userId: parentActor.userId },
    });

    try {
      await service.getStudentAttendanceHistory(STUDENT_1, otherParentActor, {});
      fail('Expected ForbiddenException');
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
      const body = (err as ForbiddenException).getResponse() as {
        code: string;
      };
      expect(body.code).toBe('SCOPE_FORBIDDEN');
    }

    prisma.attendance.findMany
      .mockResolvedValueOnce([
        {
          sessionId: SESSION_1,
          status: AttendanceStatus.present,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ])
      .mockResolvedValueOnce([]);
    prisma.attendance.count.mockResolvedValue(1);

    const ownRes = await service.getStudentAttendanceHistory(
      STUDENT_1,
      parentActor,
      {},
    );
    expect(ownRes.summary.totalMarked).toBe(1);
    expect(ownRes.summary.attendanceRatePercent).toBe(100);
    expect(ownRes.summary.currentAbsenceStreak).toBe(0);
  });

  it('returns 404 SESSION_NOT_FOUND when session does not exist', async () => {
    prisma.classSession.findUnique.mockResolvedValue(null);

    await expect(
      service.getSessionDetail(SESSION_3, adminActor),
    ).rejects.toThrow(NotFoundException);
  });

  it('getAbsenceAlerts scopes atRiskStudents and recentAlerts strictly to INSTRUCTOR classes', async () => {
    prisma.enrollment.findMany.mockResolvedValue([]);

    const emptyForInstructor = await service.getAbsenceAlerts(
      otherInstructorActor,
      {},
    );

    expect(emptyForInstructor.atRiskStudents).toEqual([]);
    expect(emptyForInstructor.recentAlerts).toEqual([]);
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();

    prisma.enrollment.findMany.mockResolvedValue([
      {
        student: {
          id: STUDENT_1,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          status: StudentStatus.active,
          branchId: BRANCH_1,
          currentBelt: { name: 'Đai Trắng', colorHex: '#F8FAFC' },
          familyAccount: { guardianName: 'Anh A', phone: '0901111111' },
        },
        trainingClass: {
          id: CLASS_1,
          code: 'CLS-01',
          name: 'Thiếu nhi cơ bản',
          branchId: BRANCH_1,
          branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
        },
      },
    ]);
    prisma.attendance.findMany.mockResolvedValue([
      {
        studentId: STUDENT_1,
        sessionId: SESSION_3,
        status: AttendanceStatus.absent_unexcused,
        session: {
          sessionDate: new Date('2026-12-22T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
      {
        studentId: STUDENT_1,
        sessionId: SESSION_2,
        status: AttendanceStatus.absent_unexcused,
        session: {
          sessionDate: new Date('2026-12-20T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
      {
        studentId: STUDENT_1,
        sessionId: SESSION_1,
        status: AttendanceStatus.absent_unexcused,
        session: {
          sessionDate: new Date('2026-12-18T00:00:00.000Z'),
          startTime: '17:30',
          status: SessionStatus.completed,
        },
      },
    ]);
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'audit-alert-1',
        entityId: STUDENT_1,
        actorRole: RoleCode.INSTRUCTOR,
        createdAt: new Date('2026-12-22T12:00:00.000Z'),
        afterData: { streakCount: 3, threshold: 3 },
        actor: { id: instructorActor.userId, fullName: instructorActor.fullName },
      },
    ]);
    prisma.student.findMany.mockResolvedValue([
      { id: STUDENT_1, studentCode: 'VS-001', fullName: 'Bé Minh An' },
    ]);

    const res = await service.getAbsenceAlerts(instructorActor, {});
    expect(res.threshold).toBe(3);
    expect(res.countMode).toBe('unexcused_only');
    expect(res.atRiskStudents).toHaveLength(1);
    expect(res.atRiskStudents[0].consecutiveAbsenceCount).toBe(3);
    expect(res.recentAlerts).toHaveLength(1);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          action: 'ABSENCE_ALERT_TRIGGERED',
          entityId: { in: [STUDENT_1] },
        }),
      }),
    );
  });

  it('handles P2002 race condition idempotently when creating absence alert notification', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);
    prisma.student.findMany.mockResolvedValue([
      {
        id: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        userId: null,
        familyAccount: { userId: parentActor.userId },
      },
    ]);
    prisma.notification.create.mockRejectedValue({ code: 'P2002' });

    const res = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          { studentId: STUDENT_1, status: AttendanceStatus.absent_unexcused },
        ],
      },
      instructorActor,
    );

    expect(res.triggeredAlerts).toEqual([]);
    expect(auditService.log).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ABSENCE_ALERT_TRIGGERED' }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ATTENDANCE_RECORDED' }),
    );
  });

  it('listSessions aggregates attendance counts and validates query filters', async () => {
    prisma.classSession.findMany.mockResolvedValue([
      {
        id: SESSION_1,
        sessionDate: new Date('2026-12-22T00:00:00.000Z'),
        startTime: '17:30',
        endTime: '19:00',
        status: SessionStatus.completed,
        trainingClass: {
          id: CLASS_1,
          code: 'CLS-01',
          name: 'Thiếu nhi cơ bản',
          colorHex: '#2563EB',
          branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
          _count: { enrollments: 5 },
        },
        instructor: { user: { fullName: 'HLV Nam' } },
        substituteInstructor: null,
        attendances: [
          { status: AttendanceStatus.present },
          { status: AttendanceStatus.present },
          { status: AttendanceStatus.late },
          { status: AttendanceStatus.absent_excused },
          { status: AttendanceStatus.absent_unexcused },
        ],
      },
    ]);

    const res = await service.listSessions(instructorActor, {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });

    expect(res.items).toHaveLength(1);
    expect(res.items[0]).toEqual(
      expect.objectContaining({
        id: SESSION_1,
        sessionDate: '2026-12-22T00:00:00.000Z',
        enrolledCount: 5,
        markedCount: 5,
        presentCount: 2,
        lateCount: 1,
        absentExcusedCount: 1,
        absentUnexcusedCount: 1,
      }),
    );
    expect(res.settings).toEqual({
      absenceAlertThreshold: 3,
      absenceCountMode: 'unexcused_only',
    });

    await expect(
      service.listSessions(adminActor, {
        fromDate: '2026-12-31',
        toDate: '2026-12-01',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.listSessions(adminActor, { classId: 'not-a-uuid' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('getSessionDetail merges active enrollments with already-marked students and computes streaks in a single batch query', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([
      {
        student: {
          id: STUDENT_1,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          status: StudentStatus.active,
          currentBelt: { name: 'Đai Trắng', colorHex: '#F8FAFC' },
        },
      },
    ]);
    prisma.attendance.findMany
      // 1st call: attendances for current session (includes STUDENT_2 who left the class after being marked)
      .mockResolvedValueOnce([
        {
          id: 'att-2',
          studentId: STUDENT_2,
          status: AttendanceStatus.present,
          trainingNote: 'Đã chuyển lớp sau buổi này',
          updatedAt: new Date('2026-12-22T12:00:00.000Z'),
          student: {
            id: STUDENT_2,
            studentCode: 'VS-002',
            fullName: 'Bé Gia Bảo',
            status: StudentStatus.active,
            currentBelt: null,
          },
        },
      ])
      // 2nd call: single batch attendance history for both students
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);

    const detail = await service.getSessionDetail(SESSION_3, instructorActor);

    expect(detail.roster).toHaveLength(2);
    expect(detail.roster[0]).toEqual(
      expect.objectContaining({
        studentId: STUDENT_1,
        consecutiveAbsenceCount: 3,
        isAlertTriggered: true,
        attendance: null,
      }),
    );
    expect(detail.roster[1]).toEqual(
      expect.objectContaining({
        studentId: STUDENT_2,
        consecutiveAbsenceCount: 0,
        isAlertTriggered: false,
      }),
    );
    expect(prisma.enrollment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [
          { enrolledAt: 'asc' },
          { student: { studentCode: 'asc' } },
        ],
      }),
    );
    expect(prisma.attendance.findMany).toHaveBeenCalledTimes(2);
  });

  it('getSessionDetail avoids N+1 queries for large rosters (25 active students)', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());

    const largeEnrollments = Array.from({ length: 25 }, (_, index) => {
      const codeNum = String(index + 1).padStart(3, '0');
      return {
        student: {
          id: `40000000-0000-4000-8000-000000000${codeNum}`,
          studentCode: `VS-202612-${codeNum}`,
          fullName: `Võ sinh ${codeNum}`,
          status: StudentStatus.active,
          currentBelt: { name: 'Đai Trắng', colorHex: '#F8FAFC' },
        },
      };
    });

    prisma.enrollment.findMany.mockResolvedValue(largeEnrollments);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);

    const detail = await service.getSessionDetail(SESSION_3, instructorActor);

    expect(detail.roster).toHaveLength(25);
    expect(detail.roster[0].studentCode).toBe('VS-202612-001');
    expect(detail.roster[24].studentCode).toBe('VS-202612-025');
    // Fixed query count regardless of roster size: 1 for session attendances + 1 batch for streaks
    expect(prisma.attendance.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.enrollment.findMany).toHaveBeenCalledTimes(1);
  });

  it('validates SaveSessionAttendanceDto with class-validator rules', async () => {
    const emptyDto = plainToInstance(SaveSessionAttendanceDto, { records: [] });
    const emptyErrors = await validate(emptyDto);
    expect(emptyErrors.length).toBeGreaterThan(0);

    const invalidNestedDto = plainToInstance(SaveSessionAttendanceDto, {
      records: [
        {
          studentId: 'invalid-uuid',
          status: 'unknown_status',
          trainingNote: 'x'.repeat(501),
        },
      ],
    });
    const nestedErrors = await validate(invalidNestedDto);
    expect(nestedErrors.length).toBeGreaterThan(0);

    const validDto = plainToInstance(SaveSessionAttendanceDto, {
      records: [
        {
          studentId: STUDENT_1,
          status: AttendanceStatus.present,
          trainingNote: 'Tập luyện tốt',
        },
        {
          studentId: STUDENT_2,
          status: AttendanceStatus.late,
          trainingNote: null,
        },
      ],
    });
    const validErrors = await validate(validDto);
    expect(validErrors).toHaveLength(0);
  });

  it('re-saving attendance after changing absent_unexcused -> present resets streak to 0 and clears student from atRiskStudents', async () => {
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({ status: SessionStatus.completed }),
    );
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany
      // 1st call: existing attendance validation
      .mockResolvedValueOnce([{ studentId: STUDENT_1 }])
      // 2nd call: updated attendance history after upsert changed SESSION_3 to present
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.present,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);

    const saveRes = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [{ studentId: STUDENT_1, status: AttendanceStatus.present }],
      },
      instructorActor,
    );

    expect(saveRes.triggeredAlerts).toEqual([]);
    expect(prisma.notification.findMany).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();

    // Verify getSessionDetail reflects consecutiveAbsenceCount = 0
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({ status: SessionStatus.completed }),
    );
    prisma.enrollment.findMany.mockResolvedValue([
      {
        student: {
          id: STUDENT_1,
          studentCode: 'VS-001',
          fullName: 'Bé Minh An',
          status: StudentStatus.active,
          currentBelt: null,
        },
      },
    ]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([
        {
          id: 'att-3',
          studentId: STUDENT_1,
          status: AttendanceStatus.present,
          trainingNote: null,
          updatedAt: new Date('2026-12-22T12:00:00.000Z'),
          student: {
            id: STUDENT_1,
            studentCode: 'VS-001',
            fullName: 'Bé Minh An',
            status: StudentStatus.active,
            currentBelt: null,
          },
        },
      ])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.present,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);

    const detailAfter = await service.getSessionDetail(
      SESSION_3,
      instructorActor,
    );
    expect(detailAfter.roster[0].consecutiveAbsenceCount).toBe(0);
    expect(detailAfter.roster[0].isAlertTriggered).toBe(false);
  });

  it('batches notification dedupe check in a single findMany query (no N+1) for multiple at-risk students and skips archived students', async () => {
    prisma.classSession.findUnique.mockResolvedValue(makeSessionRecord());
    prisma.enrollment.findMany.mockResolvedValue([
      { studentId: STUDENT_1 },
      { studentId: STUDENT_2 },
    ]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_1,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_2,
          sessionId: SESSION_3,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_2,
          sessionId: SESSION_2,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-20T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
        {
          studentId: STUDENT_2,
          sessionId: SESSION_1,
          status: AttendanceStatus.absent_unexcused,
          session: {
            sessionDate: new Date('2026-12-18T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);
    prisma.student.findMany.mockResolvedValue([
      {
        id: STUDENT_1,
        studentCode: 'VS-001',
        fullName: 'Bé Minh An',
        status: StudentStatus.active,
        userId: null,
        familyAccount: { userId: parentActor.userId },
      },
      {
        id: STUDENT_2,
        studentCode: 'VS-002',
        fullName: 'Bé Đã Lưu Trữ',
        status: StudentStatus.archived,
        userId: null,
        familyAccount: { userId: otherParentActor.userId },
      },
    ]);

    const res = await service.saveSessionRecords(
      SESSION_3,
      {
        records: [
          { studentId: STUDENT_1, status: AttendanceStatus.absent_unexcused },
          { studentId: STUDENT_2, status: AttendanceStatus.absent_unexcused },
        ],
      },
      instructorActor,
    );

    expect(prisma.notification.findMany).toHaveBeenCalledTimes(1);
    expect(res.triggeredAlerts).toHaveLength(1);
    expect(res.triggeredAlerts[0].studentId).toBe(STUDENT_1);
    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
  });

  it('BR-07 IDOR: allows substitute INSTRUCTOR to save records, enforces STUDENT self-only and INSTRUCTOR class-scope on student history', async () => {
    // Substitute instructor CAN save records on substituted session
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({
        substituteInstructor: {
          userId: otherInstructorActor.userId,
          user: {
            id: otherInstructorActor.userId,
            fullName: otherInstructorActor.fullName,
          },
        },
      }),
    );
    prisma.enrollment.findMany.mockResolvedValue([{ studentId: STUDENT_1 }]);
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.present,
          session: {
            sessionDate: new Date('2026-12-22T00:00:00.000Z'),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);

    const subSaveRes = await service.saveSessionRecords(
      SESSION_3,
      { records: [{ studentId: STUDENT_1, status: AttendanceStatus.present }] },
      otherInstructorActor,
    );
    expect(subSaveRes.savedCount).toBe(1);

    // STUDENT IDOR: own record allowed, another student blocked with 403
    prisma.student.findUnique.mockResolvedValue({
      id: STUDENT_1,
      branchId: BRANCH_1,
      studentCode: 'VS-001',
      fullName: 'Học viên 1',
      status: StudentStatus.active,
      userId: studentActor.userId,
      branch: { id: BRANCH_1, code: 'CN-01', name: 'Cơ sở 1' },
      currentBelt: null,
      familyAccount: null,
    });

    await expect(
      service.getStudentAttendanceHistory(STUDENT_1, otherStudentActor, {}),
    ).rejects.toThrow(ForbiddenException);

    // Unassigned INSTRUCTOR blocked with 403 on student history
    prisma.enrollment.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.getStudentAttendanceHistory(STUDENT_1, otherInstructorActor, {}),
    ).rejects.toThrow(ForbiddenException);

    // STUDENT reading own history succeeds and sanitizes float/NaN/Infinity pagination
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prisma.attendance.count.mockResolvedValue(0);

    const ownRes = await service.getStudentAttendanceHistory(
      STUDENT_1,
      studentActor,
      { page: Number.POSITIVE_INFINITY, pageSize: 10.7 },
    );
    expect(ownRes.pagination).toEqual({
      page: 1,
      pageSize: 10,
      total: 0,
      totalPages: 0,
    });
    expect(prisma.attendance.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        skip: 0,
        take: 10,
      }),
    );

    // Fractional page=2.9 and huge pageSize=500 are clamped safely to integers
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    const clampedRes = await service.getStudentAttendanceHistory(
      STUDENT_1,
      studentActor,
      { page: 2.9, pageSize: 500 },
    );
    expect(clampedRes.pagination.page).toBe(2);
    expect(clampedRes.pagination.pageSize).toBe(100);
    expect(prisma.attendance.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        skip: 100,
        take: 100,
      }),
    );
  });

  it('CR-03: recordLateCheckIn marks student late in 1 tap with checkedInAt timestamp, breaks streak, and logs ATTENDANCE_LATE_CHECKIN', async () => {
    prisma.classSession.findUnique.mockResolvedValue(
      makeSessionRecord({ status: SessionStatus.completed }),
    );
    prisma.enrollment.findFirst.mockResolvedValue({ id: 'enr-1' });
    prisma.attendance.findMany
      .mockResolvedValueOnce([
        {
          id: 'att-1',
          status: AttendanceStatus.absent_unexcused,
          trainingNote: 'Nghỉ đầu giờ',
          checkedInAt: null,
        },
      ])
      .mockResolvedValueOnce([
        {
          studentId: STUDENT_1,
          sessionId: SESSION_3,
          status: AttendanceStatus.late,
          session: {
            sessionDate: new Date(`${getTodayVnDateKey()}T00:00:00.000Z`),
            startTime: '17:30',
            status: SessionStatus.completed,
          },
        },
      ]);
    prisma.attendance.upsert.mockImplementation(async ({ update }) => ({
      id: 'att-1',
      studentId: STUDENT_1,
      status: update.status,
      trainingNote: update.trainingNote,
      checkedInAt: update.checkedInAt,
      updatedAt: new Date(),
    }));
    prisma.systemSetting.findMany.mockResolvedValue([]);

    const res = await service.recordLateCheckIn(
      SESSION_3,
      { studentId: STUDENT_1 },
      instructorActor,
      '127.0.0.1',
    );

    expect(res.record.status).toBe(AttendanceStatus.late);
    expect(res.record.checkedInAt).toBeInstanceOf(Date);
    expect(res.record.trainingNote).toBe('Nghỉ đầu giờ');
    expect(res.consecutiveAbsenceCount).toBe(0);
    expect(res.message).toMatch(/Đã điểm danh bù \(đi trễ\) lúc \d{2}:\d{2}\./);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ATTENDANCE_LATE_CHECKIN',
        entityType: 'class_session',
        entityId: SESSION_3,
        afterData: expect.objectContaining({
          studentId: STUDENT_1,
          previousStatus: AttendanceStatus.absent_unexcused,
          newStatus: AttendanceStatus.late,
        }),
      }),
    );
  });

  it('CR-03: blocks INSTRUCTOR from editing or late-checking-in a past-day session (403 ATTENDANCE_EDIT_WINDOW_EXPIRED), while ADMIN is allowed', async () => {
    const pastSession = makeSessionRecord({
      sessionDate: new Date('2020-01-01T00:00:00.000Z'),
      status: SessionStatus.completed,
    });
    prisma.classSession.findUnique.mockResolvedValue(pastSession);

    // Detail reports canEdit = false for INSTRUCTOR
    prisma.systemSetting.findMany.mockResolvedValue([]);
    prisma.enrollment.findMany.mockResolvedValue([]);
    prisma.attendance.findMany.mockResolvedValue([]);
    const detailInst = await service.getSessionDetail(SESSION_3, instructorActor);
    expect(detailInst.session.canEdit).toBe(false);
    expect(detailInst.session.editLockedReason).toMatch(/Chỉ Chủ CLB/);

    // INSTRUCTOR blocked on saveSessionRecords and recordLateCheckIn
    await expect(
      service.saveSessionRecords(
        SESSION_3,
        {
          records: [
            { studentId: STUDENT_1, status: AttendanceStatus.present },
          ],
        },
        instructorActor,
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.recordLateCheckIn(
        SESSION_3,
        { studentId: STUDENT_1 },
        instructorActor,
      ),
    ).rejects.toThrow(ForbiddenException);

    // ADMIN still allowed to late-check-in on past-day session
    prisma.enrollment.findFirst.mockResolvedValue({ id: 'enr-1' });
    prisma.attendance.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    prisma.attendance.upsert.mockResolvedValue({
      id: 'att-admin',
      studentId: STUDENT_1,
      status: AttendanceStatus.late,
      trainingNote: null,
      checkedInAt: new Date(),
      updatedAt: new Date(),
    });
    const adminRes = await service.recordLateCheckIn(
      SESSION_3,
      { studentId: STUDENT_1 },
      adminActor,
    );
    expect(adminRes.record.status).toBe(AttendanceStatus.late);
  });
});
