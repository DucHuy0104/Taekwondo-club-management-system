import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ClassStatus,
  EnrollmentStatus,
  Prisma,
  RecordStatus,
  StudentStatus,
  UserStatus,
  WaitingListStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import {
  EnrollStudentDto,
  GenerateSessionsDto,
  ReplaceClassSchedulesDto,
  TransferStudentDto,
  UpdateClassDto,
  UpdateInstructorDto,
  UpdateSessionDto,
} from './dto/class-operations.dto';
import { CreateClassDto } from './dto/create-class.dto';
import { CreateInstructorDto } from './dto/create-instructor.dto';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ListClassesQuery {
  branchId?: string;
  status?: ClassStatus;
  search?: string;
  studentId?: string;
}

@Injectable()
export class ClassesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ==========================================
  // 1. Instructors (FR-09, BR-08)
  // ==========================================

  async listInstructors(branchId?: string, status?: RecordStatus) {
    const where: Prisma.InstructorWhereInput = {};
    if (status) {
      where.status = status;
    }
    if (branchId) {
      where.branchId = branchId;
    }

    const items = await this.prisma.instructor.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        branch: { select: { id: true, code: true, name: true } },
        beltRank: { select: { id: true, code: true, name: true, colorHex: true } },
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            status: true,
          },
        },
      },
    });

    return { items };
  }

  async updateInstructor(
    id: string,
    dto: UpdateInstructorDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.instructor.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, fullName: true, phone: true, status: true },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'INSTRUCTOR_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ huấn luyện viên.',
        details: [],
      });
    }

    if (dto.branchId !== undefined) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: dto.branchId },
        select: { id: true, status: true },
      });
      if (!branch || branch.status !== RecordStatus.active) {
        throw new NotFoundException({
          code: 'BRANCH_NOT_FOUND',
          message: 'Chi nhánh không tồn tại hoặc đang ngừng hoạt động.',
          details: [],
        });
      }
    }

    if (dto.beltRankId) {
      const belt = await this.prisma.beltRank.findUnique({
        where: { id: dto.beltRankId },
        select: { id: true },
      });
      if (!belt) {
        throw new NotFoundException({
          code: 'BELT_RANK_NOT_FOUND',
          message: 'Không tìm thấy cấp đai đã chọn.',
          details: [],
        });
      }
    }

    const nextPhone =
      dto.phone !== undefined ? dto.phone?.trim() || null : undefined;
    if (nextPhone) {
      const conflictUser = await this.prisma.user.findFirst({
        where: {
          id: { not: existing.userId },
          phone: nextPhone,
        },
        select: { id: true },
      });
      if (conflictUser) {
        throw new ConflictException({
          code: 'USER_ALREADY_EXISTS',
          message: 'Số điện thoại này đã được sử dụng cho tài khoản khác.',
          details: [],
        });
      }
    }

    const nextFullName =
      dto.fullName !== undefined ? dto.fullName.trim() : undefined;
    const nextUserStatus =
      dto.status !== undefined
        ? dto.status === RecordStatus.active
          ? UserStatus.active
          : UserStatus.inactive
        : undefined;

    const instructor = await this.prisma.$transaction(async (tx) => {
      if (
        nextFullName !== undefined ||
        nextPhone !== undefined ||
        nextUserStatus !== undefined
      ) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(nextFullName !== undefined ? { fullName: nextFullName } : {}),
            ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
            ...(nextUserStatus !== undefined ? { status: nextUserStatus } : {}),
          },
        });
      }

      return tx.instructor.update({
        where: { id },
        data: {
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          ...(dto.beltRankId !== undefined
            ? { beltRankId: dto.beltRankId }
            : {}),
          ...(dto.certificates !== undefined
            ? {
                certificates: dto.certificates
                  .map((c) => c.trim())
                  .filter(Boolean),
              }
            : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          beltRank: {
            select: { id: true, code: true, name: true, colorHex: true },
          },
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              status: true,
            },
          },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'INSTRUCTOR_UPDATED',
      entityType: 'instructor',
      entityId: id,
      beforeData: {
        branchId: existing.branchId,
        beltRankId: existing.beltRankId,
        status: existing.status,
        fullName: existing.user.fullName,
      },
      afterData: {
        branchId: instructor.branchId,
        beltRankId: instructor.beltRankId,
        status: instructor.status,
        fullName: instructor.user.fullName,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      instructor,
      message: 'Đã cập nhật hồ sơ huấn luyện viên thành công.',
    };
  }

  async createInstructor(
    dto: CreateInstructorDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          ...(dto.phone ? [{ phone: dto.phone.trim() }] : []),
        ],
      },
    });

    if (existing) {
      throw new ConflictException({
        code: 'USER_ALREADY_EXISTS',
        message: 'Email hoặc số điện thoại HLV đã tồn tại.',
        details: [],
      });
    }

    const instructorRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.INSTRUCTOR },
    });
    if (!instructorRole) {
      throw new BadRequestException({
        code: 'ROLE_NOT_FOUND',
        message: 'Không tìm thấy vai trò INSTRUCTOR trong hệ thống.',
        details: [],
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: dto.fullName.trim(),
          email: normalizedEmail,
          phone: dto.phone?.trim() ?? null,
          passwordHash,
          userRoles: {
            create: [{ roleId: instructorRole.id, branchId: dto.branchId }],
          },
        },
      });

      return tx.instructor.create({
        data: {
          branchId: dto.branchId,
          userId: user.id,
          beltRankId: dto.beltRankId ?? null,
          certificates: dto.certificates ?? [],
        },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          beltRank: { select: { id: true, code: true, name: true, colorHex: true } },
          user: { select: { id: true, fullName: true, email: true, phone: true } },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'INSTRUCTOR_CREATED',
      entityType: 'instructor',
      entityId: created.id,
      afterData: {
        branchId: created.branchId,
        fullName: created.user.fullName,
      },
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  // ==========================================
  // 2. Classes & Weekly Schedules (FR-10, UC-03)
  // ==========================================

  async listClasses(actor: AuthenticatedUser, query: ListClassesQuery) {
    const andConditions: Prisma.TrainingClassWhereInput[] = [];
    const studentId = query.studentId?.trim() || undefined;

    if (studentId && !UUID_REGEX.test(studentId)) {
      throw new BadRequestException({
        code: 'INVALID_UUID',
        message: 'Tham số studentId phải là UUID hợp lệ.',
        details: [{ field: 'studentId' }],
      });
    }

    if (query.status) {
      andConditions.push({ status: query.status });
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      andConditions.push({
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { code: { contains: term, mode: 'insensitive' } },
          { targetGroup: { contains: term, mode: 'insensitive' } },
        ],
      });
    }

    let scopedEnrollmentFilter: Prisma.EnrollmentWhereInput | null = null;

    if (actor.roles.includes(RoleCode.ADMIN)) {
      if (query.branchId) {
        andConditions.push({ branchId: query.branchId });
      }
      if (studentId) {
        andConditions.push({
          enrollments: {
            some: {
              studentId,
              status: EnrollmentStatus.active,
            },
          },
        });
      }
    } else if (actor.roles.includes(RoleCode.INSTRUCTOR)) {
      andConditions.push({
        schedules: {
          some: {
            instructor: { userId: actor.userId },
          },
        },
      });
      if (studentId) {
        andConditions.push({
          enrollments: {
            some: {
              studentId,
              status: EnrollmentStatus.active,
            },
          },
        });
      }
    } else if (actor.roles.includes(RoleCode.PARENT)) {
      if (studentId) {
        const ownChild = await this.prisma.student.findFirst({
          where: {
            id: studentId,
            status: { not: StudentStatus.archived },
            familyAccount: { userId: actor.userId },
          },
          select: { id: true },
        });
        if (!ownChild) {
          throw new ForbiddenException({
            code: 'SCOPE_FORBIDDEN',
            message: 'Bạn không có quyền xem lớp học của võ sinh này.',
            details: [],
          });
        }
      }

      scopedEnrollmentFilter = {
        status: EnrollmentStatus.active,
        ...(studentId ? { studentId } : {}),
        student: {
          status: { not: StudentStatus.archived },
          familyAccount: { userId: actor.userId },
        },
      };
      andConditions.push({
        enrollments: { some: scopedEnrollmentFilter },
      });
    } else if (actor.roles.includes(RoleCode.STUDENT)) {
      if (studentId) {
        const ownStudent = await this.prisma.student.findFirst({
          where: {
            id: studentId,
            userId: actor.userId,
            status: { not: StudentStatus.archived },
          },
          select: { id: true },
        });
        if (!ownStudent) {
          throw new ForbiddenException({
            code: 'SCOPE_FORBIDDEN',
            message: 'Bạn không có quyền xem lớp học của võ sinh này.',
            details: [],
          });
        }
      }

      scopedEnrollmentFilter = {
        status: EnrollmentStatus.active,
        ...(studentId ? { studentId } : {}),
        student: {
          status: { not: StudentStatus.archived },
          userId: actor.userId,
        },
      };
      andConditions.push({
        enrollments: { some: scopedEnrollmentFilter },
      });
    } else {
      throw new ForbiddenException({
        code: 'INSUFFICIENT_PERMISSION',
        message: 'Bạn không có quyền xem danh sách lớp học.',
        details: [],
      });
    }

    const where: Prisma.TrainingClassWhereInput =
      andConditions.length > 0 ? { AND: andConditions } : {};

    const classes = await this.prisma.trainingClass.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        schedules: {
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
          include: {
            instructor: {
              include: {
                user: { select: { id: true, fullName: true } },
              },
            },
          },
        },
        ...(scopedEnrollmentFilter
          ? {
              enrollments: {
                where: scopedEnrollmentFilter,
                select: { studentId: true },
              },
            }
          : {}),
        _count: {
          select: {
            enrollments: { where: { status: EnrollmentStatus.active } },
            waitingLists: { where: { status: WaitingListStatus.waiting } },
          },
        },
      },
    });

    return {
      items: classes.map((cls) => {
        const scopedEnrollments =
          'enrollments' in cls && Array.isArray(cls.enrollments)
            ? (cls.enrollments as Array<{ studentId: string }>)
            : [];
        const enrolledStudentIds = Array.from(
          new Set(scopedEnrollments.map((e) => e.studentId)),
        );

        return {
          id: cls.id,
          code: cls.code,
          name: cls.name,
          targetGroup: cls.targetGroup,
          maxCapacity: cls.maxCapacity,
          colorHex: cls.colorHex,
          status: cls.status,
          branch: cls.branch,
          activeEnrollmentCount: cls._count.enrollments,
          waitingListCount: cls._count.waitingLists,
          enrolledStudentIds,
          schedules: cls.schedules.map((sc) => ({
            id: sc.id,
            dayOfWeek: sc.dayOfWeek,
            startTime: sc.startTime,
            endTime: sc.endTime,
            roomName: sc.roomName,
            instructorId: sc.instructorId,
            instructorName: sc.instructor.user.fullName,
          })),
          createdAt: cls.createdAt,
        };
      }),
    };
  }

  async createClass(
    dto: CreateClassDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    if (dto.schedules) {
      for (const slot of dto.schedules) {
        if (slot.startTime >= slot.endTime) {
          throw new BadRequestException({
            code: 'INVALID_TIME_RANGE',
            message: 'Giờ bắt đầu ca học phải nhỏ hơn giờ kết thúc.',
            details: [slot],
          });
        }
      }
    }

    const branch = await this.prisma.branch.findUnique({
      where: { id: dto.branchId },
      select: { id: true, status: true },
    });
    if (!branch || branch.status !== 'active') {
      throw new NotFoundException({
        code: 'BRANCH_NOT_FOUND',
        message: 'Chi nhánh không tồn tại hoặc đang ngừng hoạt động.',
        details: [],
      });
    }

    if (dto.schedules && dto.schedules.length > 0) {
      const uniqueInstructorIds = Array.from(
        new Set(dto.schedules.map((s) => s.instructorId)),
      );
      const validInstructors = await this.prisma.instructor.findMany({
        where: {
          id: { in: uniqueInstructorIds },
          status: 'active',
        },
        select: { id: true, branchId: true },
      });
      if (validInstructors.length !== uniqueInstructorIds.length) {
        throw new NotFoundException({
          code: 'INSTRUCTOR_NOT_FOUND',
          message: 'Huấn luyện viên được phân công không tồn tại hoặc đang ngừng hoạt động.',
          details: [],
        });
      }
      if (validInstructors.some((inst) => inst.branchId !== dto.branchId)) {
        throw new BadRequestException({
          code: 'BRANCH_MISMATCH',
          message: 'Huấn luyện viên phải thuộc cùng chi nhánh với lớp học.',
          details: [],
        });
      }
    }

    const code =
      dto.code?.trim().toUpperCase() ||
      `CLS-${randomBytes(3).toString('hex').toUpperCase()}`;

    const duplicate = await this.prisma.trainingClass.findUnique({
      where: { code },
    });
    if (duplicate) {
      throw new ConflictException({
        code: 'CLASS_CODE_EXISTS',
        message: 'Mã lớp học đã tồn tại.',
        details: [],
      });
    }

    const created = await this.prisma.trainingClass.create({
      data: {
        branchId: dto.branchId,
        code,
        name: dto.name.trim(),
        targetGroup: dto.targetGroup?.trim() ?? null,
        maxCapacity: dto.maxCapacity ?? 0, // 0 = unlimited, >0 = capped (CR-02)
        colorHex: dto.colorHex ?? '#2563EB',
        status: dto.status ?? ClassStatus.open,
        ...(dto.schedules && dto.schedules.length > 0
          ? {
              schedules: {
                create: dto.schedules.map((s) => ({
                  instructorId: s.instructorId,
                  dayOfWeek: s.dayOfWeek,
                  startTime: s.startTime,
                  endTime: s.endTime,
                  roomName: s.roomName?.trim() ?? null,
                })),
              },
            }
          : {}),
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        schedules: {
          include: {
            instructor: {
              include: { user: { select: { id: true, fullName: true } } },
            },
          },
        },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'CLASS_CREATED',
      entityType: 'class',
      entityId: created.id,
      afterData: {
        code: created.code,
        name: created.name,
        branchId: created.branchId,
        maxCapacity: created.maxCapacity,
        scheduleCount: created.schedules.length,
      },
      ipAddress: ipAddress ?? null,
    });

    return created;
  }

  async updateClass(
    id: string,
    dto: UpdateClassDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.trainingClass.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }

    if (dto.maxCapacity !== undefined && dto.maxCapacity > 0) {
      const activeCount = await this.prisma.enrollment.count({
        where: { classId: id, status: EnrollmentStatus.active },
      });
      if (dto.maxCapacity < activeCount) {
        throw new BadRequestException({
          code: 'CAPACITY_BELOW_ENROLLED',
          message: `Sức chứa tối đa (${dto.maxCapacity}) không được nhỏ hơn sĩ số đang học hiện tại (${activeCount}).`,
          details: [],
        });
      }
    }

    const updated = await this.prisma.trainingClass.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.targetGroup !== undefined
          ? { targetGroup: dto.targetGroup?.trim() || null }
          : {}),
        ...(dto.maxCapacity !== undefined ? { maxCapacity: dto.maxCapacity } : {}),
        ...(dto.colorHex ? { colorHex: dto.colorHex } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'CLASS_UPDATED',
      entityType: 'class',
      entityId: id,
      beforeData: {
        name: existing.name,
        maxCapacity: existing.maxCapacity,
        status: existing.status,
      },
      afterData: {
        name: updated.name,
        maxCapacity: updated.maxCapacity,
        status: updated.status,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  async replaceClassSchedules(
    classId: string,
    dto: ReplaceClassSchedulesDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    for (const slot of dto.schedules) {
      if (slot.startTime >= slot.endTime) {
        throw new BadRequestException({
          code: 'INVALID_TIME_RANGE',
          message: 'Giờ bắt đầu ca học phải nhỏ hơn giờ kết thúc.',
          details: [slot],
        });
      }
    }

    const existingClass = await this.prisma.trainingClass.findUnique({
      where: { id: classId },
      include: { schedules: { select: { id: true } } },
    });
    if (!existingClass) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }

    const uniqueInstructorIds = Array.from(
      new Set(dto.schedules.map((s) => s.instructorId)),
    );
    const validInstructors = await this.prisma.instructor.findMany({
      where: {
        id: { in: uniqueInstructorIds },
        status: RecordStatus.active,
      },
      select: { id: true, branchId: true },
    });

    if (validInstructors.length !== uniqueInstructorIds.length) {
      throw new NotFoundException({
        code: 'INSTRUCTOR_NOT_FOUND',
        message:
          'Huấn luyện viên được phân công không tồn tại hoặc đang ngừng hoạt động.',
        details: [],
      });
    }

    if (
      validInstructors.some((inst) => inst.branchId !== existingClass.branchId)
    ) {
      throw new BadRequestException({
        code: 'BRANCH_MISMATCH',
        message: 'Huấn luyện viên phải thuộc cùng chi nhánh với lớp học.',
        details: [],
      });
    }

    const updatedClass = await this.prisma.$transaction(async (tx) => {
      await tx.classSchedule.deleteMany({ where: { classId } });
      await tx.classSchedule.createMany({
        data: dto.schedules.map((slot) => ({
          classId,
          instructorId: slot.instructorId,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          roomName: slot.roomName?.trim() || null,
        })),
      });

      return tx.trainingClass.findUniqueOrThrow({
        where: { id: classId },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          schedules: {
            orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
            include: {
              instructor: {
                include: { user: { select: { id: true, fullName: true } } },
              },
            },
          },
          _count: {
            select: {
              enrollments: { where: { status: EnrollmentStatus.active } },
              waitingLists: { where: { status: WaitingListStatus.waiting } },
            },
          },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'CLASS_SCHEDULES_UPDATED',
      entityType: 'class',
      entityId: classId,
      beforeData: { scheduleCount: existingClass.schedules.length },
      afterData: { scheduleCount: updatedClass.schedules.length },
      ipAddress: ipAddress ?? null,
    });

    return {
      class: {
        id: updatedClass.id,
        code: updatedClass.code,
        name: updatedClass.name,
        targetGroup: updatedClass.targetGroup,
        maxCapacity: updatedClass.maxCapacity,
        colorHex: updatedClass.colorHex,
        status: updatedClass.status,
        branch: updatedClass.branch,
        activeEnrollmentCount: updatedClass._count.enrollments,
        waitingListCount: updatedClass._count.waitingLists,
        schedules: updatedClass.schedules.map((sc) => ({
          id: sc.id,
          dayOfWeek: sc.dayOfWeek,
          startTime: sc.startTime,
          endTime: sc.endTime,
          roomName: sc.roomName,
          instructorId: sc.instructorId,
          instructorName: sc.instructor.user.fullName,
        })),
        createdAt: updatedClass.createdAt,
      },
      message: 'Đã cập nhật lịch học hàng tuần thành công.',
    };
  }

  // ==========================================
  // 3. Roster, Enrollment & Waiting List (FR-12, BR-09, TC-13)
  // ==========================================

  async getRoster(classId: string, actor: AuthenticatedUser) {
    const cls = await this.prisma.trainingClass.findUnique({
      where: { id: classId },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        schedules: {
          include: {
            instructor: {
              select: { id: true, userId: true },
            },
          },
        },
      },
    });

    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }

    if (
      actor.roles.includes(RoleCode.INSTRUCTOR) &&
      !actor.roles.includes(RoleCode.ADMIN)
    ) {
      const assigned = cls.schedules.some(
        (s) => s.instructor.userId === actor.userId,
      );
      if (!assigned) {
        throw new ForbiddenException({
          code: 'SCOPE_FORBIDDEN',
          message: 'Bạn không được phân công phụ trách lớp học này.',
          details: [],
        });
      }
    }

    const [enrollments, waitingList] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { classId, status: EnrollmentStatus.active },
        orderBy: { enrolledAt: 'asc' },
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
      this.prisma.waitingList.findMany({
        where: { classId, status: WaitingListStatus.waiting },
        orderBy: { priorityOrder: 'asc' },
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              fullName: true,
              status: true,
            },
          },
        },
      }),
    ]);

    return {
      class: {
        id: cls.id,
        code: cls.code,
        name: cls.name,
        maxCapacity: cls.maxCapacity,
        branch: cls.branch,
      },
      enrollments,
      waitingList,
    };
  }

  async enrollStudent(
    classId: string,
    dto: EnrollStudentDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const [cls, student] = await Promise.all([
      this.prisma.trainingClass.findUnique({ where: { id: classId } }),
      this.prisma.student.findUnique({ where: { id: dto.studentId } }),
    ]);

    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }
    if (cls.status === ClassStatus.paused || cls.status === ClassStatus.closed) {
      throw new BadRequestException({
        code: 'CLASS_NOT_ACCEPTING_ENROLLMENT',
        message: 'Lớp học đang tạm ngưng hoặc đã đóng, không thể ghi danh thêm.',
        details: [],
      });
    }
    if (!student || student.status === 'archived') {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh hợp lệ.',
        details: [],
      });
    }
    if (student.status === 'pending' || student.status === 'locked') {
      throw new BadRequestException({
        code: 'STUDENT_NOT_ELIGIBLE_FOR_ENROLLMENT',
        message:
          'Chỉ được ghi danh võ sinh đang ở trạng thái Đang học, Tập thử hoặc Bảo lưu.',
        details: [],
      });
    }
    if (student.branchId !== cls.branchId) {
      throw new BadRequestException({
        code: 'BRANCH_MISMATCH',
        message: 'Võ sinh và lớp học không thuộc cùng một chi nhánh.',
        details: [],
      });
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const existingActive = await tx.enrollment.findFirst({
        where: {
          classId,
          studentId: dto.studentId,
          status: EnrollmentStatus.active,
        },
      });

      if (existingActive) {
        throw new ConflictException({
          code: 'ALREADY_ENROLLED',
          message: 'Võ sinh đã được ghi danh đang học trong lớp này.',
          details: [],
        });
      }

      const isUnlimited = cls.maxCapacity <= 0;
      const activeCount = isUnlimited
        ? 0
        : await tx.enrollment.count({
            where: { classId, status: EnrollmentStatus.active },
          });

      if (isUnlimited || activeCount < cls.maxCapacity) {
        const enrollment = await tx.enrollment.create({
          data: {
            classId,
            studentId: dto.studentId,
            status: EnrollmentStatus.active,
          },
          include: {
            student: { select: { id: true, studentCode: true, fullName: true } },
          },
        });
        return { outcome: 'enrolled' as const, enrollment };
      }

      const alreadyWaiting = await tx.waitingList.findFirst({
        where: {
          classId,
          studentId: dto.studentId,
          status: WaitingListStatus.waiting,
        },
      });
      if (alreadyWaiting) {
        throw new ConflictException({
          code: 'ALREADY_WAITLISTED',
          message: 'Học viên đã nằm trong danh sách chờ của lớp này.',
          details: [],
        });
      }

      const lastWait = await tx.waitingList.findFirst({
        where: { classId },
        orderBy: { priorityOrder: 'desc' },
        select: { priorityOrder: true },
      });

      const waitingEntry = await tx.waitingList.create({
        data: {
          classId,
          studentId: dto.studentId,
          priorityOrder: (lastWait?.priorityOrder ?? 0) + 1,
          status: WaitingListStatus.waiting,
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
        },
      });

      return { outcome: 'waitlisted' as const, waitingEntry };
    });

    if (result.outcome === 'enrolled') {
      await this.auditService.log({
        actorId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'STUDENT_ENROLLED',
        entityType: 'enrollment',
        entityId: result.enrollment.id,
        afterData: {
          classId,
          studentId: dto.studentId,
        },
        ipAddress: ipAddress ?? null,
      });

      return {
        outcome: 'enrolled',
        message: 'Đã ghi danh học viên vào lớp thành công.',
        enrollment: result.enrollment,
      };
    }

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'STUDENT_WAITLISTED',
      entityType: 'waiting_list',
      entityId: result.waitingEntry.id,
      afterData: {
        classId,
        studentId: dto.studentId,
        priorityOrder: result.waitingEntry.priorityOrder,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      outcome: 'waitlisted',
      message: `Lớp đã đạt sức chứa tối đa (${cls.maxCapacity}). Học viên đã được đưa vào danh sách chờ ở vị trí #${result.waitingEntry.priorityOrder}.`,
      waitingEntry: result.waitingEntry,
    };
  }

  // ==========================================
  // 4. Class Transfer (BR-06, TC-14)
  // ==========================================

  async transferStudent(
    dto: TransferStudentDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    if (dto.fromClassId === dto.toClassId) {
      throw new BadRequestException({
        code: 'SAME_CLASS_TRANSFER',
        message: 'Lớp đích phải khác lớp hiện tại.',
        details: [],
      });
    }

    const [fromClass, toClass] = await Promise.all([
      this.prisma.trainingClass.findUnique({ where: { id: dto.fromClassId } }),
      this.prisma.trainingClass.findUnique({ where: { id: dto.toClassId } }),
    ]);
    if (!fromClass) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp nguồn.',
        details: [],
      });
    }
    if (!toClass) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp đích.',
        details: [],
      });
    }
    if (fromClass.branchId !== toClass.branchId) {
      throw new BadRequestException({
        code: 'BRANCH_MISMATCH',
        message: 'Không thể chuyển lớp chéo giữa hai chi nhánh khác nhau.',
        details: [],
      });
    }
    if (
      toClass.status === ClassStatus.paused ||
      toClass.status === ClassStatus.closed
    ) {
      throw new BadRequestException({
        code: 'CLASS_NOT_ACCEPTING_ENROLLMENT',
        message: 'Lớp đích đang tạm ngưng hoặc đã đóng, không thể chuyển lớp.',
        details: [],
      });
    }

    const transferRecord = await this.prisma.$transaction(async (tx) => {
      const activeFrom = await tx.enrollment.findFirst({
        where: {
          classId: dto.fromClassId,
          studentId: dto.studentId,
          status: EnrollmentStatus.active,
        },
      });
      if (!activeFrom) {
        throw new NotFoundException({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Võ sinh hiện không đang học ở lớp nguồn.',
          details: [],
        });
      }

      const alreadyInTarget = await tx.enrollment.findFirst({
        where: {
          classId: dto.toClassId,
          studentId: dto.studentId,
          status: EnrollmentStatus.active,
        },
      });
      if (alreadyInTarget) {
        throw new ConflictException({
          code: 'ALREADY_ENROLLED',
          message: 'Võ sinh đã đang theo học ở lớp đích.',
          details: [],
        });
      }

      // CR-02: Enforce cap only when target class has maxCapacity > 0
      if (toClass.maxCapacity > 0) {
        const targetCount = await tx.enrollment.count({
          where: { classId: dto.toClassId, status: EnrollmentStatus.active },
        });
        if (targetCount >= toClass.maxCapacity) {
          throw new ConflictException({
            code: 'CLASS_FULL',
            message: 'Lớp đích đã đủ sĩ số, không thể chuyển lớp trực tiếp.',
            details: [],
          });
        }
      }

      await tx.enrollment.update({
        where: { id: activeFrom.id },
        data: { status: EnrollmentStatus.transferred },
      });

      await tx.enrollment.create({
        data: {
          classId: dto.toClassId,
          studentId: dto.studentId,
          status: EnrollmentStatus.active,
        },
      });

      // Append-only class transfer history (BR-06, TC-14)
      return tx.classTransferHistory.create({
        data: {
          studentId: dto.studentId,
          fromClassId: dto.fromClassId,
          toClassId: dto.toClassId,
          reason: dto.reason?.trim() ?? null,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'STUDENT_TRANSFERRED',
      entityType: 'class_transfer_history',
      entityId: transferRecord.id,
      afterData: {
        studentId: dto.studentId,
        fromClassId: dto.fromClassId,
        toClassId: dto.toClassId,
        reason: dto.reason ?? null,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      message: 'Đã chuyển lớp thành công và đã lưu vào lịch sử chuyển lớp.',
      transfer: transferRecord,
    };
  }

  async promoteFromWaitingList(
    classId: string,
    entryId: string,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const cls = await this.prisma.trainingClass.findUnique({
      where: { id: classId },
    });
    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }
    if (cls.status === ClassStatus.paused || cls.status === ClassStatus.closed) {
      throw new BadRequestException({
        code: 'CLASS_NOT_ACCEPTING_ENROLLMENT',
        message: 'Lớp học đang tạm ngưng hoặc đã đóng.',
        details: [],
      });
    }

    const promoted = await this.prisma.$transaction(async (tx) => {
      const entry = await tx.waitingList.findFirst({
        where: { id: entryId, classId, status: WaitingListStatus.waiting },
        include: {
          student: {
            select: { id: true, status: true, branchId: true },
          },
        },
      });
      if (!entry) {
        throw new NotFoundException({
          code: 'WAITING_ENTRY_NOT_FOUND',
          message: 'Không tìm thấy mục đang chờ trong danh sách chờ.',
          details: [],
        });
      }

      if (
        !entry.student ||
        entry.student.status === 'archived' ||
        entry.student.status === 'pending' ||
        entry.student.status === 'locked'
      ) {
        throw new BadRequestException({
          code: 'STUDENT_NOT_ELIGIBLE_FOR_ENROLLMENT',
          message:
            'Học viên hiện không đủ điều kiện vào lớp (đang chờ duyệt, bị khóa hoặc đã lưu trữ).',
          details: [],
        });
      }

      const existingActive = await tx.enrollment.findFirst({
        where: {
          classId,
          studentId: entry.studentId,
          status: EnrollmentStatus.active,
        },
      });
      if (existingActive) {
        throw new ConflictException({
          code: 'ALREADY_ENROLLED',
          message: 'Võ sinh đã được ghi danh đang học trong lớp này.',
          details: [],
        });
      }

      // CR-02: Enforce cap only when class has maxCapacity > 0
      if (cls.maxCapacity > 0) {
        const activeCount = await tx.enrollment.count({
          where: { classId, status: EnrollmentStatus.active },
        });
        if (activeCount >= cls.maxCapacity) {
          throw new ConflictException({
            code: 'CLASS_FULL',
            message: 'Lớp học hiện vẫn đủ sĩ số, chưa có suất trống.',
            details: [],
          });
        }
      }

      await tx.waitingList.update({
        where: { id: entry.id },
        data: { status: WaitingListStatus.enrolled },
      });

      return tx.enrollment.create({
        data: {
          classId,
          studentId: entry.studentId,
          status: EnrollmentStatus.active,
        },
        include: {
          student: { select: { id: true, studentCode: true, fullName: true } },
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'WAITING_LIST_PROMOTED',
      entityType: 'enrollment',
      entityId: promoted.id,
      afterData: {
        classId,
        waitingListEntryId: entryId,
        studentId: promoted.studentId,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      message: `Đã đưa võ sinh ${promoted.student.fullName} từ danh sách chờ vào lớp thành công.`,
      enrollment: promoted,
    };
  }

  // ==========================================
  // 5. Class Sessions Generation & Substitution (FR-11)
  // ==========================================

  async listSessions(classId: string, actor: AuthenticatedUser) {
    if (!actor.roles.includes(RoleCode.ADMIN)) {
      if (actor.roles.includes(RoleCode.INSTRUCTOR)) {
        const assigned = await this.prisma.classSchedule.findFirst({
          where: { classId, instructor: { userId: actor.userId } },
        });
        if (!assigned) {
          throw new ForbiddenException({
            code: 'SCOPE_FORBIDDEN',
            message: 'Bạn không được phân công phụ trách lớp học này.',
            details: [],
          });
        }
      } else if (actor.roles.includes(RoleCode.PARENT)) {
        const childEnrolled = await this.prisma.enrollment.findFirst({
          where: {
            classId,
            status: EnrollmentStatus.active,
            student: {
              status: { not: StudentStatus.archived },
              familyAccount: { userId: actor.userId },
            },
          },
          select: { id: true },
        });
        if (!childEnrolled) {
          throw new ForbiddenException({
            code: 'SCOPE_FORBIDDEN',
            message: 'Bạn không có quyền xem lịch buổi học của lớp này.',
            details: [],
          });
        }
      } else if (actor.roles.includes(RoleCode.STUDENT)) {
        const selfEnrolled = await this.prisma.enrollment.findFirst({
          where: {
            classId,
            status: EnrollmentStatus.active,
            student: {
              status: { not: StudentStatus.archived },
              userId: actor.userId,
            },
          },
          select: { id: true },
        });
        if (!selfEnrolled) {
          throw new ForbiddenException({
            code: 'SCOPE_FORBIDDEN',
            message: 'Bạn không có quyền xem lịch buổi học của lớp này.',
            details: [],
          });
        }
      } else {
        throw new ForbiddenException({
          code: 'SCOPE_FORBIDDEN',
          message: 'Bạn không có quyền xem lịch buổi học của lớp này.',
          details: [],
        });
      }
    }

    const items = await this.prisma.classSession.findMany({
      where: { classId },
      orderBy: [{ sessionDate: 'asc' }, { startTime: 'asc' }],
      include: {
        instructor: {
          include: { user: { select: { id: true, fullName: true } } },
        },
        substituteInstructor: {
          include: { user: { select: { id: true, fullName: true } } },
        },
      },
    });

    return { items };
  }

  async generateSessions(
    classId: string,
    dto: GenerateSessionsDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const from = new Date(dto.fromDate);
    const to = new Date(dto.toDate);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
      throw new BadRequestException({
        code: 'INVALID_DATE_RANGE',
        message: 'Khoảng ngày sinh lịch học không hợp lệ.',
        details: [],
      });
    }

    const diffDays = Math.ceil((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays > 90) {
      throw new BadRequestException({
        code: 'RANGE_TOO_LARGE',
        message: 'Chỉ được sinh lịch tối đa 90 ngày mỗi lần.',
        details: [],
      });
    }

    const cls = await this.prisma.trainingClass.findUnique({
      where: { id: classId },
      include: { schedules: true },
    });

    if (!cls) {
      throw new NotFoundException({
        code: 'CLASS_NOT_FOUND',
        message: 'Không tìm thấy lớp học.',
        details: [],
      });
    }

    if (cls.schedules.length === 0) {
      throw new BadRequestException({
        code: 'NO_WEEKLY_SCHEDULES',
        message: 'Lớp học chưa có lịch học cố định trong tuần.',
        details: [],
      });
    }

    const existingSessions = await this.prisma.classSession.findMany({
      where: {
        classId,
        sessionDate: { gte: from, lte: to },
      },
      select: { sessionDate: true, startTime: true },
    });

    const existingKeys = new Set(
      existingSessions.map(
        (s) => `${s.sessionDate.toISOString().slice(0, 10)}_${s.startTime}`,
      ),
    );

    const toCreate: Prisma.ClassSessionCreateManyInput[] = [];
    const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
    const endUtc = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));

    while (cursor <= endUtc) {
      // JS getUTCDay(): 0 = Sun, 1 = Mon ... 6 = Sat -> map to ISO 1..7
      const isoDay = cursor.getUTCDay() === 0 ? 7 : cursor.getUTCDay();
      const dateStr = cursor.toISOString().slice(0, 10);

      for (const slot of cls.schedules) {
        if (slot.dayOfWeek === isoDay) {
          const key = `${dateStr}_${slot.startTime}`;
          if (!existingKeys.has(key)) {
            toCreate.push({
              classId,
              sessionDate: new Date(cursor.getTime()),
              startTime: slot.startTime,
              endTime: slot.endTime,
              instructorId: slot.instructorId,
            });
            existingKeys.add(key);
          }
        }
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    if (toCreate.length > 0) {
      await this.prisma.classSession.createMany({ data: toCreate });
      await this.auditService.log({
        actorId: actor.userId,
        actorRole: actor.roles[0] ?? null,
        action: 'CLASS_SESSIONS_GENERATED',
        entityType: 'class',
        entityId: classId,
        afterData: {
          fromDate: dto.fromDate,
          toDate: dto.toDate,
          createdCount: toCreate.length,
        },
        ipAddress: ipAddress ?? null,
      });
    }

    return {
      createdCount: toCreate.length,
      message: `Đã sinh ${toCreate.length} buổi học mới.`,
    };
  }

  async updateSession(
    sessionId: string,
    dto: UpdateSessionDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.classSession.findUnique({
      where: { id: sessionId },
      include: {
        trainingClass: { select: { branchId: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'SESSION_NOT_FOUND',
        message: 'Không tìm thấy buổi học.',
        details: [],
      });
    }

    if (
      dto.substituteInstructorId !== undefined &&
      dto.substituteInstructorId !== null
    ) {
      const subInstructor = await this.prisma.instructor.findUnique({
        where: { id: dto.substituteInstructorId },
        include: {
          user: { select: { status: true } },
        },
      });
      if (!subInstructor) {
        throw new NotFoundException({
          code: 'INSTRUCTOR_NOT_FOUND',
          message: 'Không tìm thấy huấn luyện viên dạy thay.',
          details: [],
        });
      }
      if (subInstructor.branchId !== existing.trainingClass.branchId) {
        throw new BadRequestException({
          code: 'BRANCH_MISMATCH',
          message:
            'Huấn luyện viên dạy thay phải thuộc cùng chi nhánh với lớp học.',
          details: [],
        });
      }
      if (
        subInstructor.status !== RecordStatus.active ||
        subInstructor.user.status !== UserStatus.active
      ) {
        throw new BadRequestException({
          code: 'INSTRUCTOR_INACTIVE',
          message:
            'Huấn luyện viên dạy thay hiện đang ngừng hoạt động hoặc bị khóa tài khoản.',
          details: [],
        });
      }
    }

    const updated = await this.prisma.classSession.update({
      where: { id: sessionId },
      data: {
        ...(dto.substituteInstructorId !== undefined
          ? { substituteInstructorId: dto.substituteInstructorId }
          : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'SESSION_UPDATED',
      entityType: 'class_session',
      entityId: sessionId,
      beforeData: {
        status: existing.status,
        substituteInstructorId: existing.substituteInstructorId,
      },
      afterData: {
        status: updated.status,
        substituteInstructorId: updated.substituteInstructorId,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }
}
