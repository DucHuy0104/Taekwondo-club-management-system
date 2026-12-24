import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  EnrollmentStatus,
  NotificationChannel,
  NotificationStatus,
  Prisma,
  SessionStatus,
  StudentStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import {
  LateCheckInDto,
  SaveSessionAttendanceDto,
} from './dto/attendance.dto';
import {
  AbsenceCountMode,
  AbsenceStreakResult,
  calculateConsecutiveAbsences,
} from './utils/absence-streak.util';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function getTodayVnDateKey(now: Date = new Date()): string {
  const vnTime = new Date(now.getTime() + VN_OFFSET_MS);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTimeVn(date: Date): string {
  const vnTime = new Date(date.getTime() + VN_OFFSET_MS);
  const hours = String(vnTime.getUTCHours()).padStart(2, '0');
  const minutes = String(vnTime.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_ABSENCE_THRESHOLD = 3;
const DEFAULT_ABSENCE_COUNT_MODE: AbsenceCountMode = 'unexcused_only';

export interface AbsenceAlertSettings {
  absenceAlertThreshold: number;
  absenceCountMode: AbsenceCountMode;
}

export interface ListAttendanceSessionsQuery {
  classId?: string;
  branchId?: string;
  fromDate?: string;
  toDate?: string;
  status?: SessionStatus;
}

export interface StudentAttendanceHistoryQuery {
  page?: number;
  pageSize?: number;
  classId?: string;
  fromDate?: string;
  toDate?: string;
}

export interface ListAbsenceAlertsQuery {
  classId?: string;
  branchId?: string;
}

interface SessionAccessShape {
  instructor: { userId: string };
  substituteInstructor: { userId: string } | null;
  trainingClass: {
    schedules: Array<{ instructor: { userId: string } }>;
  };
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ==========================================
  // 1. List Sessions for Attendance (FR-13, BR-07)
  // ==========================================

  async listSessions(
    actor: AuthenticatedUser,
    query: ListAttendanceSessionsQuery,
  ) {
    const classId = this.validateOptionalUuid(query.classId, 'classId');
    const branchId = this.validateOptionalUuid(query.branchId, 'branchId');
    const status = this.validateOptionalSessionStatus(query.status);
    const { fromDate, toDate } = this.parseDateRange(
      query.fromDate,
      query.toDate,
    );

    const andConditions: Prisma.ClassSessionWhereInput[] = [];

    if (classId) {
      andConditions.push({ classId });
    }
    if (branchId) {
      andConditions.push({ trainingClass: { branchId } });
    }
    if (status) {
      andConditions.push({ status });
    }
    if (fromDate || toDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (fromDate) dateFilter.gte = fromDate;
      if (toDate) dateFilter.lte = toDate;
      andConditions.push({ sessionDate: dateFilter });
    }

    if (this.isInstructorOnly(actor)) {
      andConditions.push(this.buildInstructorSessionScope(actor.userId));
    }

    const where: Prisma.ClassSessionWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const [sessions, settings] = await Promise.all([
      this.prisma.classSession.findMany({
        where,
        orderBy: [{ sessionDate: 'desc' }, { startTime: 'desc' }],
        include: {
          trainingClass: {
            select: {
              id: true,
              code: true,
              name: true,
              colorHex: true,
              branch: { select: { id: true, code: true, name: true } },
              _count: {
                select: {
                  enrollments: {
                    where: {
                      status: EnrollmentStatus.active,
                      student: { status: { not: StudentStatus.archived } },
                    },
                  },
                },
              },
            },
          },
          instructor: {
            include: { user: { select: { fullName: true } } },
          },
          substituteInstructor: {
            include: { user: { select: { fullName: true } } },
          },
          attendances: {
            select: { status: true },
          },
        },
      }),
      this.getAbsenceAlertSettings(branchId),
    ]);

    return {
      items: sessions.map((session) => {
        let presentCount = 0;
        let lateCount = 0;
        let absentExcusedCount = 0;
        let absentUnexcusedCount = 0;

        for (const att of session.attendances) {
          if (att.status === AttendanceStatus.present) presentCount += 1;
          else if (att.status === AttendanceStatus.late) lateCount += 1;
          else if (att.status === AttendanceStatus.absent_excused) {
            absentExcusedCount += 1;
          } else if (att.status === AttendanceStatus.absent_unexcused) {
            absentUnexcusedCount += 1;
          }
        }

        const editAccess = this.evaluateSessionEditAccess(session, actor);

        return {
          id: session.id,
          sessionDate:
            session.sessionDate instanceof Date
              ? session.sessionDate.toISOString()
              : String(session.sessionDate),
          startTime: session.startTime,
          endTime: session.endTime,
          status: session.status,
          canEdit: editAccess.canEdit,
          editLockedReason: editAccess.editLockedReason,
          trainingClass: {
            id: session.trainingClass.id,
            code: session.trainingClass.code,
            name: session.trainingClass.name,
            colorHex: session.trainingClass.colorHex,
            branch: session.trainingClass.branch,
          },
          instructorName: session.instructor.user.fullName,
          substituteInstructorName:
            session.substituteInstructor?.user.fullName ?? null,
          enrolledCount: session.trainingClass._count.enrollments,
          markedCount: session.attendances.length,
          presentCount,
          lateCount,
          absentExcusedCount,
          absentUnexcusedCount,
        };
      }),
      settings,
    };
  }

  // ==========================================
  // 2. Session Detail & Roster with Streaks (FR-13, UC-04)
  // ==========================================

  async getSessionDetail(sessionId: string, actor: AuthenticatedUser) {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        trainingClass: {
          include: {
            branch: { select: { id: true, code: true, name: true } },
            schedules: {
              select: {
                instructor: { select: { userId: true } },
              },
            },
          },
        },
        instructor: {
          include: { user: { select: { id: true, fullName: true } } },
        },
        substituteInstructor: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Không tìm thấy buổi học.',
        details: [],
      });
    }

    this.assertCanAccessSession(session, actor);

    const [settings, activeEnrollments, sessionAttendances] = await Promise.all([
      this.getAbsenceAlertSettings(session.trainingClass.branchId),
      this.prisma.enrollment.findMany({
        where: {
          classId: session.classId,
          status: EnrollmentStatus.active,
          student: { status: { not: StudentStatus.archived } },
        },
        orderBy: [
          { enrolledAt: 'asc' },
          { student: { studentCode: 'asc' } },
        ],
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
              currentBelt: { select: { name: true, colorHex: true } },
            },
          },
        },
      }),
      this.prisma.attendance.findMany({
        where: { sessionId: session.id },
        orderBy: { student: { studentCode: 'asc' } },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
              currentBelt: { select: { name: true, colorHex: true } },
            },
          },
        },
      }),
    ]);

    const attendanceByStudentId = new Map(
      sessionAttendances.map((att) => [att.studentId, att]),
    );

    type RosterStudent = {
      id: string;
      studentCode: string;
      fullName: string;
      status: StudentStatus;
      currentBelt: { name: string; colorHex: string } | null;
    };

    const rosterStudents: RosterStudent[] = [];
    const seenStudentIds = new Set<string>();

    for (const enrollment of activeEnrollments) {
      if (!seenStudentIds.has(enrollment.student.id)) {
        seenStudentIds.add(enrollment.student.id);
        rosterStudents.push(enrollment.student);
      }
    }

    for (const att of sessionAttendances) {
      if (!seenStudentIds.has(att.student.id)) {
        seenStudentIds.add(att.student.id);
        rosterStudents.push(att.student);
      }
    }

    const studentIds = rosterStudents.map((st) => st.id);
    const streakByStudentId = await this.computeStreaksBatch(
      studentIds,
      settings.absenceCountMode,
    );

    const editAccess = this.evaluateSessionEditAccess(session, actor);

    return {
      session: {
        id: session.id,
        classId: session.classId,
        classCode: session.trainingClass.code,
        className: session.trainingClass.name,
        colorHex: session.trainingClass.colorHex,
        branch: session.trainingClass.branch,
        sessionDate: session.sessionDate,
        startTime: session.startTime,
        endTime: session.endTime,
        status: session.status,
        canEdit: editAccess.canEdit,
        editLockedReason: editAccess.editLockedReason,
        instructorName: session.instructor.user.fullName,
        substituteInstructorName:
          session.substituteInstructor?.user.fullName ?? null,
      },
      settings,
      roster: rosterStudents.map((student) => {
        const att = attendanceByStudentId.get(student.id) ?? null;
        const streak = streakByStudentId.get(student.id) ?? {
          count: 0,
          streakStartSessionId: null,
          lastAbsentDate: null,
        };

        return {
          studentId: student.id,
          studentCode: student.studentCode,
          fullName: student.fullName,
          studentStatus: student.status,
          currentBelt: student.currentBelt
            ? {
                name: student.currentBelt.name,
                colorHex: student.currentBelt.colorHex,
              }
            : null,
          attendance: att
            ? {
                id: att.id,
                status: att.status,
                trainingNote: att.trainingNote,
                checkedInAt: att.checkedInAt ?? null,
                updatedAt: att.updatedAt,
              }
            : null,
          consecutiveAbsenceCount: streak.count,
          isAlertTriggered: streak.count >= settings.absenceAlertThreshold,
        };
      }),
    };
  }

  // ==========================================
  // 3. Save Session Attendance & Trigger Alerts (FR-13, FR-14, BR-01, BR-10, OQ-13)
  // ==========================================

  async saveSessionRecords(
    sessionId: string,
    dto: SaveSessionAttendanceDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        trainingClass: {
          include: {
            schedules: {
              select: {
                instructor: { select: { userId: true } },
              },
            },
          },
        },
        instructor: { select: { userId: true } },
        substituteInstructor: { select: { userId: true } },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Không tìm thấy buổi học.',
        details: [],
      });
    }

    this.assertCanAccessSession(session, actor);
    this.assertCanEditSession(session, actor);

    const seenIds = new Set<string>();
    const duplicateIds = new Set<string>();
    for (const rec of dto.records) {
      if (seenIds.has(rec.studentId)) {
        duplicateIds.add(rec.studentId);
      } else {
        seenIds.add(rec.studentId);
      }
    }
    if (duplicateIds.size > 0) {
      throw new BadRequestException({
        code: 'DUPLICATE_STUDENT_IN_PAYLOAD',
        message: 'Danh sách điểm danh có võ sinh bị trùng lặp.',
        details: Array.from(duplicateIds).map((studentId) => ({ studentId })),
      });
    }

    const payloadStudentIds = Array.from(seenIds);

    const [activeEnrollments, existingAttendances] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: {
          classId: session.classId,
          studentId: { in: payloadStudentIds },
          status: EnrollmentStatus.active,
        },
        select: { studentId: true },
      }),
      this.prisma.attendance.findMany({
        where: {
          sessionId: session.id,
          studentId: { in: payloadStudentIds },
        },
        select: { studentId: true, checkedInAt: true },
      }),
    ]);

    const existingCheckedInByStudent = new Map(
      existingAttendances.map((a) => [a.studentId, a.checkedInAt ?? null]),
    );

    const allowedStudentIds = new Set<string>([
      ...activeEnrollments.map((e) => e.studentId),
      ...existingAttendances.map((a) => a.studentId),
    ]);

    const notEnrolledIds = payloadStudentIds.filter(
      (id) => !allowedStudentIds.has(id),
    );
    if (notEnrolledIds.length > 0) {
      throw new BadRequestException({
        code: 'STUDENT_NOT_ENROLLED_IN_CLASS',
        message:
          'Có võ sinh không thuộc danh sách lớp học này nên không thể ghi nhận điểm danh.',
        details: notEnrolledIds.map((studentId) => ({ studentId })),
      });
    }

    const now = new Date();
    const nextSessionStatus = await this.prisma.$transaction(async (tx) => {
      for (const rec of dto.records) {
        const normalizedNote = rec.trainingNote?.trim() || null;
        const prevCheckedInAt =
          existingCheckedInByStudent.get(rec.studentId) ?? null;
        const nextCheckedInAt =
          rec.status === AttendanceStatus.late
            ? prevCheckedInAt ?? now
            : rec.status === AttendanceStatus.absent_unexcused ||
                rec.status === AttendanceStatus.absent_excused
              ? null
              : prevCheckedInAt;

        await tx.attendance.upsert({
          where: {
            sessionId_studentId: {
              sessionId: session.id,
              studentId: rec.studentId,
            },
          },
          update: {
            markedByUserId: actor.userId,
            status: rec.status,
            trainingNote: normalizedNote,
            checkedInAt: nextCheckedInAt,
          },
          create: {
            sessionId: session.id,
            studentId: rec.studentId,
            markedByUserId: actor.userId,
            status: rec.status,
            trainingNote: normalizedNote,
            checkedInAt: nextCheckedInAt,
          },
        });
      }

      if (session.status === SessionStatus.scheduled) {
        const updated = await tx.classSession.update({
          where: { id: session.id },
          data: { status: SessionStatus.completed },
        });
        return updated.status;
      }

      return session.status;
    });

    const settings = await this.getAbsenceAlertSettings(
      session.trainingClass.branchId,
    );

    const streakByStudentId = await this.computeStreaksBatch(
      payloadStudentIds,
      settings.absenceCountMode,
    );

    const alertCandidates: Array<{
      studentId: string;
      streak: AbsenceStreakResult;
      dedupeKey: string;
    }> = [];

    for (const studentId of payloadStudentIds) {
      const streak = streakByStudentId.get(studentId);
      if (
        !streak ||
        streak.count < settings.absenceAlertThreshold ||
        !streak.streakStartSessionId
      ) {
        continue;
      }
      alertCandidates.push({
        studentId,
        streak,
        dedupeKey: `absence_alert:${studentId}:${streak.streakStartSessionId}`,
      });
    }

    const triggeredAlerts: Array<{
      studentId: string;
      studentCode: string;
      fullName: string;
      consecutiveAbsenceCount: number;
      threshold: number;
      dedupeKey: string;
    }> = [];

    if (alertCandidates.length > 0) {
      const candidateStudentIds = alertCandidates.map((c) => c.studentId);
      const candidateDedupeKeys = alertCandidates.map((c) => c.dedupeKey);

      const [students, existingNotifications] = await Promise.all([
        this.prisma.student.findMany({
          where: { id: { in: candidateStudentIds } },
          select: {
            id: true,
            studentCode: true,
            fullName: true,
            status: true,
            userId: true,
            familyAccount: { select: { userId: true } },
          },
        }),
        this.prisma.notification.findMany({
          where: { dedupeKey: { in: candidateDedupeKeys } },
          select: { dedupeKey: true },
        }),
      ]);

      const studentById = new Map(students.map((st) => [st.id, st]));
      const existingDedupeKeys = new Set(
        existingNotifications
          .map((n) => n.dedupeKey)
          .filter((key): key is string => Boolean(key)),
      );

      for (const candidate of alertCandidates) {
        if (existingDedupeKeys.has(candidate.dedupeKey)) {
          continue;
        }

        const student = studentById.get(candidate.studentId);
        if (student?.status === StudentStatus.archived) {
          continue;
        }

        const recipientUserId =
          student?.familyAccount?.userId ?? student?.userId ?? actor.userId;

        const created = await this.createNotificationIdempotently({
          recipientUserId,
          channel: NotificationChannel.in_app,
          eventType: 'CONSECUTIVE_ABSENCE_ALERT',
          dedupeKey: candidate.dedupeKey,
          status: NotificationStatus.queued,
        });

        if (!created) {
          continue;
        }

        await this.auditService.log({
          actorId: actor.userId,
          actorRole: actor.roles[0] ?? null,
          action: 'ABSENCE_ALERT_TRIGGERED',
          entityType: 'student',
          entityId: candidate.studentId,
          afterData: {
            sessionId: session.id,
            streakCount: candidate.streak.count,
            threshold: settings.absenceAlertThreshold,
            countMode: settings.absenceCountMode,
            streakStartSessionId: candidate.streak.streakStartSessionId,
            dedupeKey: candidate.dedupeKey,
          },
          ipAddress: ipAddress ?? null,
        });

        triggeredAlerts.push({
          studentId: candidate.studentId,
          studentCode: student?.studentCode ?? '',
          fullName: student?.fullName ?? '',
          consecutiveAbsenceCount: candidate.streak.count,
          threshold: settings.absenceAlertThreshold,
          dedupeKey: candidate.dedupeKey,
        });
      }
    }

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'ATTENDANCE_RECORDED',
      entityType: 'class_session',
      entityId: session.id,
      afterData: {
        classId: session.classId,
        savedCount: dto.records.length,
        triggeredAlertsCount: triggeredAlerts.length,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      sessionId: session.id,
      sessionStatus: nextSessionStatus,
      savedCount: dto.records.length,
      triggeredAlerts,
      message:
        triggeredAlerts.length > 0
          ? `Đã lưu điểm danh cho ${dto.records.length} võ sinh và kích hoạt ${triggeredAlerts.length} cảnh báo vắng liên tiếp.`
          : `Đã lưu điểm danh cho ${dto.records.length} võ sinh thành công.`,
    };
  }

  // ==========================================
  // 3b. 1-Tap Late Check-In ("Điểm danh bù đi trễ" — CR-03)
  // ==========================================

  async recordLateCheckIn(
    sessionId: string,
    dto: LateCheckInDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const session = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        trainingClass: {
          include: {
            schedules: {
              select: {
                instructor: { select: { userId: true } },
              },
            },
          },
        },
        instructor: { select: { userId: true } },
        substituteInstructor: { select: { userId: true } },
      },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Không tìm thấy buổi học.',
        details: [],
      });
    }

    this.assertCanAccessSession(session, actor);
    this.assertCanEditSession(session, actor);

    const [activeEnrollment, existingAttendance] = await Promise.all([
      this.prisma.enrollment.findFirst({
        where: {
          classId: session.classId,
          studentId: dto.studentId,
          status: EnrollmentStatus.active,
        },
        select: { id: true },
      }),
      this.prisma.attendance.findMany({
        where: { sessionId: session.id, studentId: dto.studentId },
        select: {
          id: true,
          status: true,
          trainingNote: true,
          checkedInAt: true,
        },
      }),
    ]);

    const existing = existingAttendance[0] ?? null;
    if (!activeEnrollment && !existing) {
      throw new BadRequestException({
        code: 'STUDENT_NOT_ENROLLED_IN_CLASS',
        message:
          'Võ sinh không thuộc danh sách lớp học này nên không thể điểm danh bù.',
        details: [{ studentId: dto.studentId }],
      });
    }

    const now = new Date();
    const resolvedNote =
      dto.trainingNote !== undefined
        ? dto.trainingNote?.trim() || null
        : existing?.trainingNote ?? null;

    const { savedRecord, nextSessionStatus } = await this.prisma.$transaction(
      async (tx) => {
        const upserted = await tx.attendance.upsert({
          where: {
            sessionId_studentId: {
              sessionId: session.id,
              studentId: dto.studentId,
            },
          },
          update: {
            markedByUserId: actor.userId,
            status: AttendanceStatus.late,
            checkedInAt: now,
            trainingNote: resolvedNote,
          },
          create: {
            sessionId: session.id,
            studentId: dto.studentId,
            markedByUserId: actor.userId,
            status: AttendanceStatus.late,
            checkedInAt: now,
            trainingNote: resolvedNote,
          },
        });

        let finalSessionStatus = session.status;
        if (session.status === SessionStatus.scheduled) {
          const updatedSession = await tx.classSession.update({
            where: { id: session.id },
            data: { status: SessionStatus.completed },
          });
          finalSessionStatus = updatedSession.status;
        }

        return {
          savedRecord: upserted,
          nextSessionStatus: finalSessionStatus,
        };
      },
    );

    const settings = await this.getAbsenceAlertSettings(
      session.trainingClass.branchId,
    );
    const streakMap = await this.computeStreaksBatch(
      [dto.studentId],
      settings.absenceCountMode,
    );
    const consecutiveAbsenceCount = streakMap.get(dto.studentId)?.count ?? 0;

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'ATTENDANCE_LATE_CHECKIN',
      entityType: 'class_session',
      entityId: session.id,
      afterData: {
        classId: session.classId,
        studentId: dto.studentId,
        previousStatus: existing?.status ?? null,
        newStatus: AttendanceStatus.late,
        checkedInAt: now.toISOString(),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      sessionId: session.id,
      sessionStatus: nextSessionStatus,
      record: {
        id: savedRecord.id,
        studentId: savedRecord.studentId,
        status: savedRecord.status,
        trainingNote: savedRecord.trainingNote,
        checkedInAt: savedRecord.checkedInAt ?? now,
        updatedAt: savedRecord.updatedAt,
      },
      consecutiveAbsenceCount,
      message: `Đã điểm danh bù (đi trễ) lúc ${formatTimeVn(now)}.`,
    };
  }

  // ==========================================
  // 4. Student Attendance History (FR-13, BR-07 IDOR)
  // ==========================================

  async getStudentAttendanceHistory(
    studentId: string,
    actor: AuthenticatedUser,
    query: StudentAttendanceHistoryQuery,
  ) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        currentBelt: {
          select: { id: true, code: true, name: true, colorHex: true },
        },
        familyAccount: { select: { id: true, userId: true } },
      },
    });

    if (!student) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }

    await this.assertCanReadStudent(student, actor);

    const rawPage = Number(query.page);
    const page =
      Number.isFinite(rawPage) && rawPage >= 1
        ? Math.min(10000, Math.floor(rawPage))
        : 1;
    const rawPageSize = Number(query.pageSize);
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize >= 1
        ? Math.min(100, Math.floor(rawPageSize))
        : 20;
    const classId = this.validateOptionalUuid(query.classId, 'classId');
    const { fromDate, toDate } = this.parseDateRange(
      query.fromDate,
      query.toDate,
    );

    const historyWhere: Prisma.AttendanceWhereInput = { studentId };
    const sessionFilter: Prisma.ClassSessionWhereInput = {};
    if (classId) {
      sessionFilter.classId = classId;
    }
    if (fromDate || toDate) {
      const dateFilter: Prisma.DateTimeFilter = {};
      if (fromDate) dateFilter.gte = fromDate;
      if (toDate) dateFilter.lte = toDate;
      sessionFilter.sessionDate = dateFilter;
    }
    if (Object.keys(sessionFilter).length > 0) {
      historyWhere.session = sessionFilter;
    }

    const [settings, allAttendances, pagedItems, total] = await Promise.all([
      this.getAbsenceAlertSettings(student.branchId),
      this.prisma.attendance.findMany({
        where: { studentId },
        select: {
          sessionId: true,
          status: true,
          session: {
            select: {
              sessionDate: true,
              startTime: true,
              status: true,
            },
          },
        },
        orderBy: [
          { session: { sessionDate: 'desc' } },
          { session: { startTime: 'desc' } },
          { sessionId: 'desc' },
        ],
      }),
      this.prisma.attendance.findMany({
        where: historyWhere,
        orderBy: [
          { session: { sessionDate: 'desc' } },
          { session: { startTime: 'desc' } },
          { sessionId: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          session: {
            select: {
              id: true,
              sessionDate: true,
              startTime: true,
              endTime: true,
              status: true,
              trainingClass: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  colorHex: true,
                  branch: { select: { id: true, code: true, name: true } },
                },
              },
              instructor: {
                include: { user: { select: { fullName: true } } },
              },
              substituteInstructor: {
                include: { user: { select: { fullName: true } } },
              },
            },
          },
          markedBy: {
            select: { id: true, fullName: true },
          },
        },
      }),
      this.prisma.attendance.count({ where: historyWhere }),
    ]);

    let present = 0;
    let late = 0;
    let absentExcused = 0;
    let absentUnexcused = 0;

    for (const att of allAttendances) {
      if (att.session.status === SessionStatus.cancelled_by_club) {
        continue;
      }
      if (att.status === AttendanceStatus.present) present += 1;
      else if (att.status === AttendanceStatus.late) late += 1;
      else if (att.status === AttendanceStatus.absent_excused) {
        absentExcused += 1;
      } else if (att.status === AttendanceStatus.absent_unexcused) {
        absentUnexcused += 1;
      }
    }

    const totalMarked = present + late + absentExcused + absentUnexcused;
    const attendanceRatePercent =
      totalMarked > 0
        ? Math.round(((present + late) / totalMarked) * 100)
        : 0;

    const streak = calculateConsecutiveAbsences(
      allAttendances.map((a) => ({
        sessionId: a.sessionId,
        sessionDate: a.session.sessionDate,
        sessionStatus: a.session.status,
        attendanceStatus: a.status,
      })),
      settings.absenceCountMode,
    );

    return {
      student: {
        id: student.id,
        studentCode: student.studentCode,
        fullName: student.fullName,
        status: student.status,
        branch: student.branch,
        currentBelt: student.currentBelt,
      },
      summary: {
        totalMarked,
        present,
        late,
        absentExcused,
        absentUnexcused,
        attendanceRatePercent,
        currentAbsenceStreak: streak.count,
        alertThreshold: settings.absenceAlertThreshold,
      },
      items: pagedItems.map((item) => ({
        id: item.id,
        sessionId: item.sessionId,
        status: item.status,
        trainingNote: item.trainingNote,
        checkedInAt: item.checkedInAt ?? null,
        updatedAt: item.updatedAt,
        markedByName: item.markedBy?.fullName ?? null,
        session: {
          id: item.session.id,
          sessionDate: item.session.sessionDate,
          startTime: item.session.startTime,
          endTime: item.session.endTime,
          status: item.session.status,
          classId: item.session.trainingClass.id,
          classCode: item.session.trainingClass.code,
          className: item.session.trainingClass.name,
          colorHex: item.session.trainingClass.colorHex,
          branch: item.session.trainingClass.branch,
          instructorName: item.session.instructor.user.fullName,
          substituteInstructorName:
            item.session.substituteInstructor?.user.fullName ?? null,
        },
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  // ==========================================
  // 5. Consecutive Absence Alerts Dashboard (FR-14, BR-01, BR-07)
  // ==========================================

  async getAbsenceAlerts(
    actor: AuthenticatedUser,
    query: ListAbsenceAlertsQuery,
  ) {
    const classId = this.validateOptionalUuid(query.classId, 'classId');
    const branchId = this.validateOptionalUuid(query.branchId, 'branchId');
    const instructorOnly = this.isInstructorOnly(actor);

    const classFilter: Prisma.TrainingClassWhereInput = {};
    if (branchId) {
      classFilter.branchId = branchId;
    }
    if (instructorOnly) {
      classFilter.OR = [
        { schedules: { some: { instructor: { userId: actor.userId } } } },
        {
          sessions: {
            some: {
              OR: [
                { instructor: { userId: actor.userId } },
                { substituteInstructor: { userId: actor.userId } },
              ],
            },
          },
        },
      ];
    }

    const enrollmentWhere: Prisma.EnrollmentWhereInput = {
      status: EnrollmentStatus.active,
      student: { status: { not: StudentStatus.archived } },
      ...(classId ? { classId } : {}),
      ...(Object.keys(classFilter).length > 0
        ? { trainingClass: classFilter }
        : {}),
    };

    const [activeEnrollments, allSettingRows] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: enrollmentWhere,
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
              branchId: true,
              currentBelt: { select: { name: true, colorHex: true } },
              familyAccount: { select: { guardianName: true, phone: true } },
            },
          },
          trainingClass: {
            select: {
              id: true,
              code: true,
              name: true,
              branchId: true,
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.systemSetting.findMany({
        where: {
          key: { in: ['absence_alert_threshold', 'absence_count_mode'] },
        },
        select: { branchId: true, key: true, value: true },
      }),
    ]);

    const effectiveBranchId =
      branchId ?? activeEnrollments[0]?.trainingClass.branchId;
    const effectiveSettings = this.resolveSettingsFromRows(
      allSettingRows,
      effectiveBranchId,
    );

    type ScopedStudentEntry = {
      student: (typeof activeEnrollments)[number]['student'];
      branch: (typeof activeEnrollments)[number]['trainingClass']['branch'];
      classes: Array<{ id: string; code: string; name: string }>;
    };

    const scopedStudentMap = new Map<string, ScopedStudentEntry>();
    for (const enr of activeEnrollments) {
      const existing = scopedStudentMap.get(enr.student.id);
      if (existing) {
        if (!existing.classes.some((c) => c.id === enr.trainingClass.id)) {
          existing.classes.push({
            id: enr.trainingClass.id,
            code: enr.trainingClass.code,
            name: enr.trainingClass.name,
          });
        }
      } else {
        scopedStudentMap.set(enr.student.id, {
          student: enr.student,
          branch: enr.trainingClass.branch,
          classes: [
            {
              id: enr.trainingClass.id,
              code: enr.trainingClass.code,
              name: enr.trainingClass.name,
            },
          ],
        });
      }
    }

    const scopedStudentIds = Array.from(scopedStudentMap.keys());

    const attendances =
      scopedStudentIds.length > 0
        ? await this.prisma.attendance.findMany({
            where: { studentId: { in: scopedStudentIds } },
            select: {
              studentId: true,
              sessionId: true,
              status: true,
              session: {
                select: {
                  sessionDate: true,
                  startTime: true,
                  status: true,
                },
              },
            },
            orderBy: [
              { session: { sessionDate: 'desc' } },
              { session: { startTime: 'desc' } },
              { sessionId: 'desc' },
            ],
          })
        : [];

    const attendancesByStudent = new Map<
      string,
      Array<(typeof attendances)[number]>
    >();
    for (const att of attendances) {
      const list = attendancesByStudent.get(att.studentId);
      if (list) {
        list.push(att);
      } else {
        attendancesByStudent.set(att.studentId, [att]);
      }
    }

    const atRiskStudents: Array<{
      studentId: string;
      studentCode: string;
      fullName: string;
      studentStatus: StudentStatus;
      currentBelt: { name: string; colorHex: string } | null;
      branch: { id: string; code: string; name: string };
      classes: Array<{ id: string; code: string; name: string }>;
      guardianName: string | null;
      guardianPhone: string | null;
      consecutiveAbsenceCount: number;
      threshold: number;
      lastAbsentDate: Date | null;
      streakStartSessionId: string | null;
    }> = [];

    for (const [studentId, entry] of scopedStudentMap.entries()) {
      const studentSettings = this.resolveSettingsFromRows(
        allSettingRows,
        entry.student.branchId,
      );
      const records = attendancesByStudent.get(studentId) ?? [];
      const streak = calculateConsecutiveAbsences(
        records.map((r) => ({
          sessionId: r.sessionId,
          sessionDate: r.session.sessionDate,
          sessionStatus: r.session.status,
          attendanceStatus: r.status,
        })),
        studentSettings.absenceCountMode,
      );

      if (streak.count >= studentSettings.absenceAlertThreshold) {
        atRiskStudents.push({
          studentId,
          studentCode: entry.student.studentCode,
          fullName: entry.student.fullName,
          studentStatus: entry.student.status,
          currentBelt: entry.student.currentBelt,
          branch: entry.branch,
          classes: entry.classes,
          guardianName: entry.student.familyAccount?.guardianName ?? null,
          guardianPhone: entry.student.familyAccount?.phone ?? null,
          consecutiveAbsenceCount: streak.count,
          threshold: studentSettings.absenceAlertThreshold,
          lastAbsentDate: streak.lastAbsentDate,
          streakStartSessionId: streak.streakStartSessionId,
        });
      }
    }

    atRiskStudents.sort((a, b) => {
      if (b.consecutiveAbsenceCount !== a.consecutiveAbsenceCount) {
        return b.consecutiveAbsenceCount - a.consecutiveAbsenceCount;
      }
      const aTime = a.lastAbsentDate ? a.lastAbsentDate.getTime() : 0;
      const bTime = b.lastAbsentDate ? b.lastAbsentDate.getTime() : 0;
      return bTime - aTime;
    });

    const mustScopeAuditLogs =
      instructorOnly || Boolean(classId) || Boolean(branchId);

    const recentAuditLogs =
      mustScopeAuditLogs && scopedStudentIds.length === 0
        ? []
        : await this.prisma.auditLog.findMany({
            where: {
              action: 'ABSENCE_ALERT_TRIGGERED',
              ...(mustScopeAuditLogs
                ? { entityId: { in: scopedStudentIds } }
                : {}),
            },
            orderBy: { createdAt: 'desc' },
            take: 20,
            include: {
              actor: { select: { id: true, fullName: true } },
            },
          });

    const alertStudentIds = Array.from(
      new Set(recentAuditLogs.map((log) => log.entityId)),
    );
    const alertStudents =
      alertStudentIds.length > 0
        ? await this.prisma.student.findMany({
            where: { id: { in: alertStudentIds } },
            select: { id: true, studentCode: true, fullName: true },
          })
        : [];
    const alertStudentById = new Map(alertStudents.map((st) => [st.id, st]));

    const recentAlerts = recentAuditLogs.map((log) => {
      const st = alertStudentById.get(log.entityId);
      return {
        id: log.id,
        studentId: log.entityId,
        studentCode: st?.studentCode ?? null,
        studentName: st?.fullName ?? null,
        actorName: log.actor?.fullName ?? null,
        actorRole: log.actorRole,
        createdAt: log.createdAt,
        details: log.afterData,
      };
    });

    return {
      threshold: effectiveSettings.absenceAlertThreshold,
      countMode: effectiveSettings.absenceCountMode,
      atRiskStudents,
      recentAlerts,
    };
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  private isInstructorOnly(actor: AuthenticatedUser): boolean {
    return (
      actor.roles.includes(RoleCode.INSTRUCTOR) &&
      !actor.roles.includes(RoleCode.ADMIN)
    );
  }

  private buildInstructorSessionScope(
    userId: string,
  ): Prisma.ClassSessionWhereInput {
    return {
      OR: [
        { instructor: { userId } },
        { substituteInstructor: { userId } },
        {
          trainingClass: {
            schedules: {
              some: { instructor: { userId } },
            },
          },
        },
      ],
    };
  }

  private assertCanAccessSession(
    session: SessionAccessShape,
    actor: AuthenticatedUser,
  ) {
    if (actor.roles.includes(RoleCode.ADMIN)) {
      return;
    }

    if (actor.roles.includes(RoleCode.INSTRUCTOR)) {
      const isPrimary = session.instructor?.userId === actor.userId;
      const isSubstitute =
        session.substituteInstructor?.userId === actor.userId;
      const isScheduled = session.trainingClass.schedules.some(
        (s) => s.instructor.userId === actor.userId,
      );

      if (isPrimary || isSubstitute || isScheduled) {
        return;
      }
    }

    throw new ForbiddenException({
      code: 'SCOPE_FORBIDDEN',
      message: 'Bạn không được phân công phụ trách hoặc dạy thay buổi học này.',
      details: [],
    });
  }

  // CR-03: Instructors may mark/edit or late-check-in only on or before the session date (same-day VN);
  // after the session date has passed, only ADMIN can modify records.
  private evaluateSessionEditAccess(
    session: { status: SessionStatus; sessionDate: Date },
    actor: AuthenticatedUser,
  ): { canEdit: boolean; editLockedReason: string | null } {
    if (session.status === SessionStatus.cancelled_by_club) {
      return {
        canEdit: false,
        editLockedReason:
          'Buổi học này đã được CLB hủy nên bảng điểm danh đã bị khóa và không thể chỉnh sửa.',
      };
    }

    if (!actor.roles.includes(RoleCode.ADMIN)) {
      const sessionDateKey =
        session.sessionDate instanceof Date
          ? session.sessionDate.toISOString().slice(0, 10)
          : String(session.sessionDate).slice(0, 10);
      const todayVn = getTodayVnDateKey();
      if (sessionDateKey < todayVn) {
        return {
          canEdit: false,
          editLockedReason:
            'Buổi học đã qua ngày diễn ra. Chỉ Chủ CLB mới có quyền chỉnh sửa hoặc điểm danh bù.',
        };
      }
    }

    return { canEdit: true, editLockedReason: null };
  }

  private assertCanEditSession(
    session: { status: SessionStatus; sessionDate: Date },
    actor: AuthenticatedUser,
  ) {
    if (session.status === SessionStatus.cancelled_by_club) {
      throw new BadRequestException({
        code: 'SESSION_CANCELLED',
        message:
          'Buổi học đã bị CLB hủy nên không thể ghi nhận hoặc chỉnh sửa điểm danh.',
        details: [],
      });
    }

    const access = this.evaluateSessionEditAccess(session, actor);
    if (!access.canEdit) {
      throw new ForbiddenException({
        code: 'ATTENDANCE_EDIT_WINDOW_EXPIRED',
        message:
          access.editLockedReason ??
          'Buổi học đã qua ngày diễn ra. Chỉ Chủ CLB mới có quyền chỉnh sửa hoặc điểm danh bù.',
        details: [],
      });
    }
  }

  private async assertCanReadStudent(
    student: {
      id: string;
      branchId: string;
      userId: string | null;
      familyAccount?: { userId: string } | null;
    },
    actor: AuthenticatedUser,
  ) {
    if (actor.roles.includes(RoleCode.ADMIN)) {
      return;
    }

    if (
      actor.roles.includes(RoleCode.PARENT) &&
      student.familyAccount?.userId === actor.userId
    ) {
      return;
    }

    if (
      actor.roles.includes(RoleCode.STUDENT) &&
      student.userId === actor.userId
    ) {
      return;
    }

    if (actor.roles.includes(RoleCode.INSTRUCTOR)) {
      const assigned = await this.prisma.enrollment.findFirst({
        where: {
          studentId: student.id,
          status: EnrollmentStatus.active,
          trainingClass: {
            OR: [
              {
                schedules: {
                  some: { instructor: { userId: actor.userId } },
                },
              },
              {
                sessions: {
                  some: {
                    OR: [
                      { instructor: { userId: actor.userId } },
                      { substituteInstructor: { userId: actor.userId } },
                    ],
                  },
                },
              },
            ],
          },
        },
      });
      if (assigned) {
        return;
      }
    }

    throw new ForbiddenException({
      code: 'SCOPE_FORBIDDEN',
      message: 'Bạn không có quyền xem lịch sử điểm danh của võ sinh này.',
      details: [],
    });
  }

  private async getAbsenceAlertSettings(
    branchId?: string,
  ): Promise<AbsenceAlertSettings> {
    const rows = await this.prisma.systemSetting.findMany({
      where: {
        key: { in: ['absence_alert_threshold', 'absence_count_mode'] },
        OR: branchId ? [{ branchId }, { branchId: null }] : [{ branchId: null }],
      },
      select: { branchId: true, key: true, value: true },
    });

    return this.resolveSettingsFromRows(rows, branchId);
  }

  private resolveSettingsFromRows(
    rows: Array<{ branchId: string | null; key: string; value: string }>,
    branchId?: string,
  ): AbsenceAlertSettings {
    const pick = (key: string): string | undefined => {
      if (branchId) {
        const branchRow = rows.find(
          (r) => r.key === key && r.branchId === branchId,
        );
        if (branchRow) return branchRow.value;
      }
      return rows.find((r) => r.key === key && r.branchId === null)?.value;
    };

    const rawThreshold = pick('absence_alert_threshold');
    const parsedThreshold = rawThreshold ? Number(rawThreshold) : NaN;
    const absenceAlertThreshold =
      Number.isFinite(parsedThreshold) && parsedThreshold >= 1
        ? Math.floor(parsedThreshold)
        : DEFAULT_ABSENCE_THRESHOLD;

    const rawMode = pick('absence_count_mode')?.trim();
    const absenceCountMode: AbsenceCountMode =
      rawMode === 'all_absences' ? 'all_absences' : DEFAULT_ABSENCE_COUNT_MODE;

    return {
      absenceAlertThreshold,
      absenceCountMode,
    };
  }

  private async computeStreaksBatch(
    studentIds: string[],
    mode: AbsenceCountMode,
  ): Promise<Map<string, AbsenceStreakResult>> {
    const result = new Map<string, AbsenceStreakResult>();
    if (studentIds.length === 0) {
      return result;
    }

    const records = await this.prisma.attendance.findMany({
      where: { studentId: { in: studentIds } },
      select: {
        studentId: true,
        sessionId: true,
        status: true,
        session: {
          select: {
            sessionDate: true,
            startTime: true,
            status: true,
          },
        },
      },
      orderBy: [
        { session: { sessionDate: 'desc' } },
        { session: { startTime: 'desc' } },
        { sessionId: 'desc' },
      ],
    });

    const grouped = new Map<string, Array<(typeof records)[number]>>();
    for (const rec of records) {
      const list = grouped.get(rec.studentId);
      if (list) {
        list.push(rec);
      } else {
        grouped.set(rec.studentId, [rec]);
      }
    }

    for (const studentId of studentIds) {
      const studentRecords = grouped.get(studentId) ?? [];
      result.set(
        studentId,
        calculateConsecutiveAbsences(
          studentRecords.map((r) => ({
            sessionId: r.sessionId,
            sessionDate: r.session.sessionDate,
            sessionStatus: r.session.status,
            attendanceStatus: r.status,
          })),
          mode,
        ),
      );
    }

    return result;
  }

  private async createNotificationIdempotently(
    data: Prisma.NotificationUncheckedCreateInput,
  ): Promise<boolean> {
    try {
      await this.prisma.notification.create({ data });
      return true;
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: string }).code === 'P2002'
      ) {
        return false;
      }
      throw err;
    }
  }

  private validateOptionalUuid(
    value: string | undefined,
    fieldName: string,
  ): string | undefined {
    const trimmed = value?.trim();
    if (!trimmed) {
      return undefined;
    }
    if (!UUID_REGEX.test(trimmed)) {
      throw new BadRequestException({
        code: 'INVALID_UUID',
        message: `Tham số ${fieldName} phải là UUID hợp lệ.`,
        details: [{ field: fieldName }],
      });
    }
    return trimmed;
  }

  private validateOptionalSessionStatus(
    status: SessionStatus | string | undefined,
  ): SessionStatus | undefined {
    const trimmed = status?.trim();
    if (!trimmed) {
      return undefined;
    }
    const validValues = Object.values(SessionStatus) as string[];
    if (!validValues.includes(trimmed)) {
      throw new BadRequestException({
        code: 'INVALID_SESSION_STATUS',
        message: 'Trạng thái buổi học lọc không hợp lệ.',
        details: [{ field: 'status' }],
      });
    }
    return trimmed as SessionStatus;
  }

  private parseDateRange(
    fromDateStr?: string,
    toDateStr?: string,
  ): { fromDate?: Date; toDate?: Date } {
    const fromDate = fromDateStr?.trim()
      ? this.parseDateOnly(fromDateStr.trim(), 'fromDate')
      : undefined;
    const toDate = toDateStr?.trim()
      ? this.parseDateOnly(toDateStr.trim(), 'toDate')
      : undefined;

    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.',
        details: [],
      });
    }

    return { fromDate, toDate };
  }

  private parseDateOnly(value: string, fieldName: string): Date {
    if (!DATE_ONLY_REGEX.test(value)) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: `Định dạng ngày ${fieldName} không hợp lệ (YYYY-MM-DD).`,
        details: [{ field: fieldName }],
      });
    }
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: `Ngày ${fieldName} không tồn tại trên lịch.`,
        details: [{ field: fieldName }],
      });
    }
    return parsed;
  }
}
