import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RecordStatus, StudentStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { CreateFamilyDto, UpdateFamilyDto } from './dto/family.dto';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ListFamiliesQuery {
  search?: string;
  branchId?: string;
  page?: number;
  pageSize?: number;
}

const FAMILY_SELECT = {
  id: true,
  branchId: true,
  guardianName: true,
  phone: true,
  email: true,
  createdAt: true,
  branch: { select: { id: true, code: true, name: true } },
  user: {
    select: { id: true, fullName: true, email: true, phone: true, status: true },
  },
  students: {
    orderBy: { studentCode: 'asc' as const },
    select: {
      id: true,
      studentCode: true,
      fullName: true,
      status: true,
      dateOfBirth: true,
    },
  },
} satisfies Prisma.FamilyAccountSelect;

@Injectable()
export class FamiliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(query: ListFamiliesQuery) {
    const rawPage = Number(query.page);
    const page = Number.isFinite(rawPage)
      ? Math.min(10_000, Math.max(1, Math.floor(rawPage)))
      : 1;
    const rawPageSize = Number(query.pageSize);
    const pageSize = Number.isFinite(rawPageSize)
      ? Math.min(100, Math.max(1, Math.floor(rawPageSize)))
      : 20;

    const where: Prisma.FamilyAccountWhereInput = {};
    if (query.branchId?.trim()) {
      const branchId = query.branchId.trim();
      if (!UUID_REGEX.test(branchId)) {
        throw new BadRequestException({
          code: 'INVALID_UUID',
          message: 'Tham số branchId phải là UUID hợp lệ.',
          details: [{ field: 'branchId' }],
        });
      }
      where.branchId = branchId;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { guardianName: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        {
          students: {
            some: {
              OR: [
                { fullName: { contains: term, mode: 'insensitive' } },
                { studentCode: { contains: term, mode: 'insensitive' } },
              ],
            },
          },
        },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.familyAccount.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: FAMILY_SELECT,
      }),
      this.prisma.familyAccount.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async create(
    dto: CreateFamilyDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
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

    const guardianName = dto.guardianName.trim();
    const phone = dto.phone.trim();
    const email = dto.email?.trim().toLowerCase() || null;

    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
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

    const parentRole = await this.prisma.role.findUnique({
      where: { code: RoleCode.PARENT },
      select: { id: true },
    });
    if (!parentRole) {
      throw new BadRequestException({
        code: 'ROLE_NOT_FOUND',
        message: 'Không tìm thấy vai trò PARENT trong hệ thống.',
        details: [],
      });
    }

    const uniqueStudentIds = Array.from(new Set(dto.studentIds ?? []));
    if (uniqueStudentIds.length > 0) {
      await this.validateStudentsForBranch(uniqueStudentIds, dto.branchId);
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const family = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: guardianName,
          email,
          phone,
          passwordHash,
          userRoles: {
            create: [{ roleId: parentRole.id, branchId: dto.branchId }],
          },
        },
        select: { id: true },
      });

      const createdFamily = await tx.familyAccount.create({
        data: {
          branchId: dto.branchId,
          userId: user.id,
          guardianName,
          phone,
          email,
        },
        select: { id: true },
      });

      if (uniqueStudentIds.length > 0) {
        await tx.student.updateMany({
          where: { id: { in: uniqueStudentIds } },
          data: { familyAccountId: createdFamily.id },
        });
      }

      return tx.familyAccount.findUniqueOrThrow({
        where: { id: createdFamily.id },
        select: FAMILY_SELECT,
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'FAMILY_ACCOUNT_CREATED',
      entityType: 'family_account',
      entityId: family.id,
      afterData: {
        branchId: family.branchId,
        userId: family.user.id,
        linkedStudentIds: uniqueStudentIds,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      family,
      message: 'Đã tạo tài khoản phụ huynh thành công.',
    };
  }

  async update(
    id: string,
    dto: UpdateFamilyDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.familyAccount.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
        students: { select: { id: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'FAMILY_NOT_FOUND',
        message: 'Không tìm thấy tài khoản phụ huynh.',
        details: [],
      });
    }

    const nextGuardianName =
      dto.guardianName !== undefined ? dto.guardianName.trim() : undefined;
    const nextPhone = dto.phone !== undefined ? dto.phone.trim() : undefined;
    const nextEmail =
      dto.email !== undefined
        ? dto.email?.trim().toLowerCase() || null
        : undefined;

    const conflictChecks: Prisma.UserWhereInput[] = [];
    if (nextPhone) {
      conflictChecks.push({ phone: nextPhone });
    }
    if (nextEmail) {
      conflictChecks.push({ email: nextEmail });
    }

    if (conflictChecks.length > 0) {
      const conflictUser = await this.prisma.user.findFirst({
        where: {
          id: { not: existing.userId },
          OR: conflictChecks,
        },
        select: { id: true },
      });
      if (conflictUser) {
        throw new ConflictException({
          code: 'USER_ALREADY_EXISTS',
          message: 'Email hoặc số điện thoại đã được sử dụng cho tài khoản khác.',
          details: [],
        });
      }
    }

    const uniqueStudentIds =
      dto.studentIds !== undefined
        ? Array.from(new Set(dto.studentIds))
        : undefined;

    if (uniqueStudentIds && uniqueStudentIds.length > 0) {
      await this.validateStudentsForBranch(uniqueStudentIds, existing.branchId);
    }

    const family = await this.prisma.$transaction(async (tx) => {
      if (
        nextGuardianName !== undefined ||
        nextPhone !== undefined ||
        nextEmail !== undefined ||
        dto.status !== undefined
      ) {
        await tx.user.update({
          where: { id: existing.userId },
          data: {
            ...(nextGuardianName !== undefined
              ? { fullName: nextGuardianName }
              : {}),
            ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
            ...(nextEmail !== undefined ? { email: nextEmail } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
        });
      }

      if (
        nextGuardianName !== undefined ||
        nextPhone !== undefined ||
        nextEmail !== undefined
      ) {
        await tx.familyAccount.update({
          where: { id },
          data: {
            ...(nextGuardianName !== undefined
              ? { guardianName: nextGuardianName }
              : {}),
            ...(nextPhone !== undefined ? { phone: nextPhone } : {}),
            ...(nextEmail !== undefined ? { email: nextEmail } : {}),
          },
        });
      }

      if (uniqueStudentIds !== undefined) {
        await tx.student.updateMany({
          where: {
            familyAccountId: id,
            ...(uniqueStudentIds.length > 0
              ? { id: { notIn: uniqueStudentIds } }
              : {}),
          },
          data: { familyAccountId: null },
        });

        if (uniqueStudentIds.length > 0) {
          await tx.student.updateMany({
            where: { id: { in: uniqueStudentIds } },
            data: { familyAccountId: id },
          });
        }
      }

      return tx.familyAccount.findUniqueOrThrow({
        where: { id },
        select: FAMILY_SELECT,
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'FAMILY_ACCOUNT_UPDATED',
      entityType: 'family_account',
      entityId: id,
      beforeData: {
        status: existing.user.status,
        linkedStudentIds: existing.students.map((s) => s.id),
      },
      afterData: {
        status: family.user.status,
        linkedStudentIds: family.students.map((s) => s.id),
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      family,
      message: 'Đã cập nhật tài khoản phụ huynh thành công.',
    };
  }

  private async validateStudentsForBranch(
    studentIds: string[],
    branchId: string,
  ) {
    const students = await this.prisma.student.findMany({
      where: { id: { in: studentIds } },
      select: { id: true, branchId: true, status: true },
    });

    if (students.length !== studentIds.length) {
      throw new NotFoundException({
        code: 'STUDENT_NOT_FOUND',
        message: 'Một hoặc nhiều hồ sơ võ sinh không tồn tại.',
        details: [],
      });
    }

    const archived = students.filter(
      (s) => s.status === StudentStatus.archived,
    );
    if (archived.length > 0) {
      throw new BadRequestException({
        code: 'STUDENT_ARCHIVED',
        message: 'Không thể gắn võ sinh đã lưu trữ vào tài khoản phụ huynh.',
        details: archived.map((s) => ({ studentId: s.id })),
      });
    }

    const wrongBranch = students.filter((s) => s.branchId !== branchId);
    if (wrongBranch.length > 0) {
      throw new BadRequestException({
        code: 'BRANCH_MISMATCH',
        message: 'Tất cả võ sinh phải thuộc cùng chi nhánh với tài khoản phụ huynh.',
        details: wrongBranch.map((s) => ({ studentId: s.id })),
      });
    }
  }
}
