import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  EnrollmentStatus,
  Prisma,
  RecordStatus,
  StudentStatus,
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
import { CreateStudentDto } from './dto/create-student.dto';
import { ProvisionStudentAccountDto } from './dto/family.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { calculateAge, getVnTodayUtcDate } from './utils/student-age.util';

export interface ListStudentsQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: StudentStatus;
  branchId?: string;
}

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getCatalog() {
    const [branches, beltRanks, minAge] = await Promise.all([
      this.prisma.branch.findMany({
        where: { status: 'active' },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true },
      }),
      this.prisma.beltRank.findMany({
        orderBy: { sortOrder: 'asc' },
        select: { id: true, code: true, name: true, sortOrder: true, colorHex: true },
      }),
      this.getMinIndependentStudentAge(),
    ]);

    return {
      branches,
      beltRanks,
      settings: {
        minIndependentStudentAge: minAge,
      },
    };
  }

  async list(actor: AuthenticatedUser, query: ListStudentsQuery) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));

    const where = await this.buildScopedWhere(actor, query);

    const [items, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          branch: { select: { id: true, code: true, name: true } },
          currentBelt: { select: { id: true, code: true, name: true, colorHex: true } },
          user: { select: { id: true, email: true, phone: true, status: true } },
          familyAccount: {
            select: { id: true, guardianName: true, phone: true, email: true },
          },
        },
      }),
      this.prisma.student.count({ where }),
    ]);

    return {
      items: items.map((s) => ({
        ...s,
        age: calculateAge(s.dateOfBirth),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getSummary(actor: AuthenticatedUser, branchId?: string) {
    const where = await this.buildScopedWhere(actor, { branchId });

    const students = await this.prisma.student.findMany({
      where,
      select: {
        status: true,
        currentBelt: {
          select: { name: true, colorHex: true },
        },
      },
    });

    let active = 0;
    let pendingOrTrial = 0;
    let onHold = 0;
    let locked = 0;
    let archived = 0;
    const beltCounts = new Map<
      string,
      { name: string; colorHex: string; count: number }
    >();

    for (const st of students) {
      if (st.status === StudentStatus.active) active += 1;
      else if (
        st.status === StudentStatus.pending ||
        st.status === StudentStatus.trial
      ) {
        pendingOrTrial += 1;
      } else if (st.status === StudentStatus.on_hold) onHold += 1;
      else if (st.status === StudentStatus.locked) locked += 1;
      else if (st.status === StudentStatus.archived) archived += 1;

      if (st.status !== StudentStatus.archived) {
        const beltName = st.currentBelt?.name || 'Chưa phân đai';
        const beltColor = st.currentBelt?.colorHex || '#94A3B8';
        const prev = beltCounts.get(beltName);
        if (prev) {
          prev.count += 1;
        } else {
          beltCounts.set(beltName, {
            name: beltName,
            colorHex: beltColor,
            count: 1,
          });
        }
      }
    }

    const nonArchivedTotal = students.length - archived;
    const beltDistribution = Array.from(beltCounts.values())
      .sort((a, b) => b.count - a.count)
      .map((item) => ({
        ...item,
        percent:
          nonArchivedTotal > 0
            ? Math.round((item.count / nonArchivedTotal) * 100)
            : 0,
      }));

    return {
      total: students.length,
      active,
      pendingOrTrial,
      onHold,
      locked,
      archived,
      beltDistribution,
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        currentBelt: { select: { id: true, code: true, name: true, colorHex: true } },
        user: { select: { id: true, email: true, phone: true, status: true } },
        familyAccount: {
          select: {
            id: true,
            userId: true,
            guardianName: true,
            phone: true,
            email: true,
          },
        },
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

    const safeFamilyAccount = student.familyAccount
      ? {
          id: student.familyAccount.id,
          guardianName: student.familyAccount.guardianName,
          phone: student.familyAccount.phone,
          email: student.familyAccount.email,
        }
      : null;

    return {
      ...student,
      familyAccount: safeFamilyAccount,
      age: calculateAge(student.dateOfBirth),
    };
  }

  async create(
    dto: CreateStudentDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    this.assertCanManageBranch(dto.branchId, actor);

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

    const dob = new Date(dto.dateOfBirth);
    if (
      Number.isNaN(dob.getTime()) ||
      dob > new Date() ||
      dob.getUTCFullYear() < 1920
    ) {
      throw new BadRequestException({
        code: 'INVALID_DATE_OF_BIRTH',
        message: 'Ngày sinh không hợp lệ (phải từ năm 1920 đến hiện tại).',
        details: [],
      });
    }

    const targetStatus = dto.status ?? StudentStatus.pending;
    if (targetStatus === StudentStatus.archived || targetStatus === StudentStatus.locked) {
      throw new BadRequestException({
        code: 'INVALID_INITIAL_STATUS',
        message: 'Không thể khởi tạo võ sinh ở trạng thái khóa hoặc lưu trữ.',
        details: [],
      });
    }

    const minAge = await this.getMinIndependentStudentAge(dto.branchId);
    const age = calculateAge(dob);
    const consentAt = dto.guardianConsentConfirmed ? new Date() : null;

    if (targetStatus === StudentStatus.active && age < minAge && !consentAt) {
      throw new UnprocessableEntityException({
        code: 'CONSENT_REQUIRED',
        message: `Võ sinh dưới ${minAge} tuổi bắt buộc phải có xác nhận đồng ý của phụ huynh/người giám hộ trước khi kích hoạt.`,
        details: [{ field: 'guardianConsentConfirmed', minAge, age }],
      });
    }

    let beltId = dto.currentBeltId ?? null;
    if (!beltId) {
      const whiteBelt = await this.prisma.beltRank.findUnique({
        where: { code: 'WHITE' },
        select: { id: true },
      });
      beltId = whiteBelt?.id ?? null;
    }

    const studentCode = this.generateStudentCode();

    const created = await this.prisma.student.create({
      data: {
        branchId: dto.branchId,
        studentCode,
        fullName: dto.fullName.trim(),
        dateOfBirth: dob,
        gender: dto.gender,
        phone: dto.phone?.trim() ?? null,
        healthNote: dto.healthNote?.trim() ?? null,
        currentBeltId: beltId,
        familyAccountId: dto.familyAccountId ?? null,
        consentGuardianAt: consentAt,
        status: targetStatus,
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        currentBelt: { select: { id: true, code: true, name: true, colorHex: true } },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'STUDENT_CREATED',
      entityType: 'student',
      entityId: created.id,
      afterData: {
        studentCode: created.studentCode,
        branchId: created.branchId,
        status: created.status,
        hasGuardianConsent: Boolean(created.consentGuardianAt),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      ...created,
      age,
    };
  }

  async update(
    id: string,
    dto: UpdateStudentDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }
    this.assertCanManageBranch(existing.branchId, actor);

    // GAP-04 / BR-05: force archive endpoint so enrollments, waitlists & subscriptions are cleaned atomically
    if (dto.status === StudentStatus.archived) {
      throw new BadRequestException({
        code: 'USE_ARCHIVE_ENDPOINT',
        message:
          'Vui lòng sử dụng thao tác Lưu trữ hồ sơ để đồng thời rút lớp và ngừng gói học.',
        details: [],
      });
    }

    const nextConsentAt = dto.guardianConsentConfirmed
      ? existing.consentGuardianAt ?? new Date()
      : existing.consentGuardianAt;
    const nextStatus = dto.status ?? existing.status;
    const minAge = await this.getMinIndependentStudentAge(existing.branchId);
    const age = calculateAge(existing.dateOfBirth);

    if (nextStatus === StudentStatus.active && age < minAge && !nextConsentAt) {
      throw new UnprocessableEntityException({
        code: 'CONSENT_REQUIRED',
        message: `Võ sinh dưới ${minAge} tuổi bắt buộc phải có xác nhận đồng ý của phụ huynh/người giám hộ trước khi kích hoạt.`,
        details: [{ field: 'guardianConsentConfirmed', minAge, age }],
      });
    }

    if (
      dto.familyAccountId !== undefined &&
      dto.familyAccountId !== null
    ) {
      if (existing.status === StudentStatus.archived) {
        throw new BadRequestException({
          code: 'STUDENT_ARCHIVED',
          message:
            'Không thể gắn tài khoản phụ huynh cho hồ sơ võ sinh đã lưu trữ.',
          details: [],
        });
      }

      const familyAccount = await this.prisma.familyAccount.findUnique({
        where: { id: dto.familyAccountId },
        select: { id: true, branchId: true },
      });
      if (!familyAccount) {
        throw new NotFoundException({
          code: 'FAMILY_ACCOUNT_NOT_FOUND',
          message: 'Không tìm thấy tài khoản phụ huynh.',
          details: [],
        });
      }
      if (familyAccount.branchId !== existing.branchId) {
        throw new BadRequestException({
          code: 'BRANCH_MISMATCH',
          message: 'Tài khoản phụ huynh phải thuộc cùng chi nhánh với võ sinh.',
          details: [],
        });
      }
    }

    const updated = await this.prisma.student.update({
      where: { id },
      data: {
        ...(dto.fullName ? { fullName: dto.fullName.trim() } : {}),
        ...(dto.gender ? { gender: dto.gender } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.healthNote !== undefined
          ? { healthNote: dto.healthNote?.trim() || null }
          : {}),
        ...(dto.currentBeltId ? { currentBeltId: dto.currentBeltId } : {}),
        ...(dto.familyAccountId !== undefined
          ? { familyAccountId: dto.familyAccountId }
          : {}),
        ...(dto.guardianConsentConfirmed ? { consentGuardianAt: nextConsentAt } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        currentBelt: { select: { id: true, code: true, name: true, colorHex: true } },
        user: { select: { id: true, email: true, phone: true, status: true } },
        familyAccount: {
          select: { id: true, guardianName: true, phone: true, email: true },
        },
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'STUDENT_UPDATED',
      entityType: 'student',
      entityId: id,
      beforeData: {
        status: existing.status,
        currentBeltId: existing.currentBeltId,
        hasGuardianConsent: Boolean(existing.consentGuardianAt),
      },
      afterData: {
        status: updated.status,
        currentBeltId: updated.currentBeltId,
        hasGuardianConsent: Boolean(updated.consentGuardianAt),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      ...updated,
      age,
    };
  }

  // Soft-delete only (BR-05): archive student, drop active enrollments & deactivate subscriptions atomically
  async archive(
    id: string,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }
    this.assertCanManageBranch(existing.branchId, actor);

    const { archived, droppedEnrollmentsCount, deactivatedSubscriptionsCount } =
      await this.prisma.$transaction(async (tx) => {
        const archivedStudent = await tx.student.update({
          where: { id },
          data: { status: StudentStatus.archived },
        });
        const droppedEnrollments = await tx.enrollment.updateMany({
          where: { studentId: id, status: EnrollmentStatus.active },
          data: { status: EnrollmentStatus.dropped },
        });
        await tx.waitingList.updateMany({
          where: { studentId: id, status: WaitingListStatus.waiting },
          data: { status: WaitingListStatus.cancelled },
        });
        const deactivatedSubs = await tx.studentSubscription.updateMany({
          where: { studentId: id, status: RecordStatus.active },
          data: { status: RecordStatus.inactive },
        });

        return {
          archived: archivedStudent,
          droppedEnrollmentsCount: droppedEnrollments.count,
          deactivatedSubscriptionsCount: deactivatedSubs.count,
        };
      });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? null,
      action: 'STUDENT_ARCHIVED',
      entityType: 'student',
      entityId: id,
      beforeData: { status: existing.status },
      afterData: {
        status: archived.status,
        droppedEnrollmentsCount,
        deactivatedSubscriptionsCount,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      id: archived.id,
      studentCode: archived.studentCode,
      status: archived.status,
      droppedEnrollmentsCount,
      deactivatedSubscriptionsCount,
      message:
        droppedEnrollmentsCount > 0 || deactivatedSubscriptionsCount > 0
          ? `Đã lưu trữ hồ sơ (đồng thời rút khỏi ${droppedEnrollmentsCount} lớp và ngừng ${deactivatedSubscriptionsCount} gói học đang áp dụng).`
          : 'Đã lưu trữ hồ sơ võ sinh (không xóa khỏi lịch sử).',
    };
  }

  // Provision independent STUDENT login account for students aged >= min_independent_student_age (FR-06, BR-04)
  async provisionAccount(
    id: string,
    dto: ProvisionStudentAccountDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const email = dto.email?.trim().toLowerCase() || null;
    const phone = dto.phone?.trim() || null;

    if (!email && !phone) {
      throw new BadRequestException({
        code: 'IDENTIFIER_REQUIRED',
        message: 'Vui lòng cung cấp ít nhất email hoặc số điện thoại để tạo tài khoản.',
        details: [],
      });
    }

    const student = await this.prisma.student.findUnique({
      where: { id },
    });
    if (!student) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ võ sinh.',
        details: [],
      });
    }

    this.assertCanManageBranch(student.branchId, actor);

    if (student.status === StudentStatus.archived) {
      throw new BadRequestException({
        code: 'STUDENT_ARCHIVED',
        message: 'Không thể cấp tài khoản đăng nhập cho hồ sơ võ sinh đã lưu trữ.',
        details: [],
      });
    }

    if (student.userId) {
      throw new ConflictException({
        code: 'STUDENT_ALREADY_HAS_ACCOUNT',
        message: 'Võ sinh này đã được cấp tài khoản đăng nhập độc lập.',
        details: [],
      });
    }

    const minAge = await this.getMinIndependentStudentAge(student.branchId);
    const age = calculateAge(student.dateOfBirth, getVnTodayUtcDate());
    if (age < minAge) {
      throw new UnprocessableEntityException({
        code: 'STUDENT_TOO_YOUNG_FOR_ACCOUNT',
        message: `Võ sinh phải từ đủ ${minAge} tuổi trở lên mới được cấp tài khoản đăng nhập độc lập.`,
        details: [{ age, minAge }],
      });
    }

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { id: true },
    });
    if (existingUser) {
      throw new ConflictException({
        code: 'USER_ALREADY_EXISTS',
        message: 'Email hoặc số điện thoại đã được sử dụng cho tài khoản khác.',
        details: [],
      });
    }

    const studentRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.STUDENT },
      select: { id: true },
    });
    if (!studentRole) {
      throw new BadRequestException({
        code: 'ROLE_NOT_FOUND',
        message: 'Không tìm thấy vai trò STUDENT trong hệ thống.',
        details: [],
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: student.fullName,
          email,
          phone,
          passwordHash,
          userRoles: {
            create: [{ roleId: studentRole.id, branchId: student.branchId }],
          },
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
        },
      });

      await tx.student.update({
        where: { id: student.id },
        data: { userId: user.id },
      });

      return user;
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'STUDENT_ACCOUNT_PROVISIONED',
      entityType: 'student',
      entityId: student.id,
      afterData: {
        userId: createdUser.id,
        age,
        minAge,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      studentId: student.id,
      user: createdUser,
      message: 'Đã cấp tài khoản đăng nhập độc lập cho võ sinh thành công.',
    };
  }

  private async getMinIndependentStudentAge(branchId?: string): Promise<number> {
    let setting = branchId
      ? await this.prisma.systemSetting.findFirst({
          where: { key: 'min_independent_student_age', branchId },
        })
      : null;

    if (!setting) {
      setting = await this.prisma.systemSetting.findFirst({
        where: { key: 'min_independent_student_age', branchId: null },
      });
    }

    const parsed = setting ? Number(setting.value) : 16;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 16;
  }

  private async buildScopedWhere(
    actor: AuthenticatedUser,
    query: ListStudentsQuery,
  ): Promise<Prisma.StudentWhereInput> {
    const where: Prisma.StudentWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { fullName: { contains: term, mode: 'insensitive' } },
        { studentCode: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
      ];
    }

    if (actor.roles.includes(RoleCode.ADMIN)) {
      if (query.branchId) {
        where.branchId = query.branchId;
      }
      return where;
    }

    if (actor.roles.includes(RoleCode.PARENT)) {
      where.familyAccount = { userId: actor.userId };
      return where;
    }

    if (actor.roles.includes(RoleCode.STUDENT)) {
      where.userId = actor.userId;
      return where;
    }

    if (actor.roles.includes(RoleCode.INSTRUCTOR)) {
      where.enrollments = {
        some: {
          status: 'active',
          trainingClass: {
            schedules: {
              some: {
                instructor: { userId: actor.userId },
              },
            },
          },
        },
      };
      return where;
    }

    throw new ForbiddenException({
      code: 'INSUFFICIENT_PERMISSION',
      message: 'Bạn không có quyền xem danh sách võ sinh.',
      details: [],
    });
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
          status: 'active',
          trainingClass: {
            schedules: {
              some: { instructor: { userId: actor.userId } },
            },
          },
        },
      });
      if (assigned) {
        return;
      }
    }

    throw new ForbiddenException({
      code: 'SCOPE_FORBIDDEN',
      message: 'Bạn không có quyền xem hồ sơ võ sinh này.',
      details: [],
    });
  }

  private assertCanManageBranch(branchId: string, actor: AuthenticatedUser) {
    if (actor.roles.includes(RoleCode.ADMIN) || actor.branchIds.length === 0) {
      return;
    }
    if (!actor.branchIds.includes(branchId)) {
      throw new ForbiddenException({
        code: 'SCOPE_FORBIDDEN',
        message: 'Bạn không có quyền thao tác với võ sinh ngoài chi nhánh phụ trách.',
        details: [],
      });
    }
  }

  private generateStudentCode(): string {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    return `VS-${y}${m}${d}-${suffix}`;
  }
}
