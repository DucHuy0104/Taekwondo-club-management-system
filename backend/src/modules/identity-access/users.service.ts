import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RoleCode } from './constants/roles.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list(page = 1, pageSize = 20) {
    const rawPage = Number(page);
    const safePage = Number.isFinite(rawPage)
      ? Math.min(10_000, Math.max(1, Math.floor(rawPage)))
      : 1;
    const rawSize = Number(pageSize);
    const safeSize = Number.isFinite(rawSize)
      ? Math.min(100, Math.max(1, Math.floor(rawSize)))
      : 20;

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (safePage - 1) * safeSize,
        take: safeSize,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
          userRoles: {
            include: {
              role: { select: { code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      this.prisma.user.count(),
    ]);

    return {
      items: users.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        status: u.status,
        createdAt: u.createdAt,
        roles: u.userRoles.map((ur) => ({
          code: ur.role.code,
          name: ur.role.name,
          branch: ur.branch,
        })),
      })),
      pagination: {
        page: safePage,
        pageSize: safeSize,
        total,
        totalPages: Math.ceil(total / safeSize),
      },
    };
  }

  async create(
    dto: CreateUserDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException({
        code: 'IDENTIFIER_REQUIRED',
        message: 'Phải cung cấp ít nhất email hoặc số điện thoại.',
        details: [],
      });
    }

    const normalizedEmail = dto.email?.trim().toLowerCase() ?? null;
    const normalizedPhone = dto.phone?.trim() ?? null;

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [
          ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
        ],
      },
    });

    if (existing) {
      throw new ConflictException({
        code: 'USER_ALREADY_EXISTS',
        message: 'Email hoặc số điện thoại đã được sử dụng.',
        details: [],
      });
    }

    const roleRecords = await this.prisma.role.findMany({
      where: { code: { in: dto.roles } },
    });

    if (roleRecords.length !== dto.roles.length) {
      throw new BadRequestException({
        code: 'INVALID_ROLE',
        message: 'Một hoặc nhiều vai trò không tồn tại trong hệ thống.',
        details: [],
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const created = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        passwordHash,
        userRoles: {
          create: roleRecords.map((role) => ({
            roleId: role.id,
            branchId: dto.branchId ?? null,
          })),
        },
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        createdAt: true,
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'USER_CREATED',
      entityType: 'user',
      entityId: created.id,
      afterData: {
        fullName: created.fullName,
        email: created.email,
        roles: dto.roles,
        branchId: dto.branchId ?? null,
      },
      ipAddress: ipAddress ?? null,
    });

    return { ...created, roles: dto.roles };
  }

  async update(
    userId: string,
    dto: UpdateUserDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { userRoles: { include: { role: true } } },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'Không tìm thấy tài khoản.',
        details: [],
      });
    }

    if (userId === actor.userId) {
      if (dto.status && dto.status !== 'active') {
        throw new BadRequestException({
          code: 'CANNOT_LOCK_SELF',
          message: 'Bạn không thể tự khóa hoặc vô hiệu hóa chính tài khoản của mình.',
          details: [],
        });
      }
      if (dto.roles && !dto.roles.includes(RoleCode.ADMIN)) {
        throw new BadRequestException({
          code: 'CANNOT_REMOVE_OWN_ADMIN_ROLE',
          message: 'Bạn không thể tự gỡ quyền Quản trị viên của chính mình.',
          details: [],
        });
      }
    }

    const beforeData = {
      fullName: existing.fullName,
      status: existing.status,
      roles: existing.userRoles.map((ur) => ur.role.code),
    };

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.roles && dto.roles.length > 0) {
        const roleRecords = await tx.role.findMany({
          where: { code: { in: dto.roles } },
        });
        if (roleRecords.length !== dto.roles.length) {
          throw new BadRequestException({
            code: 'INVALID_ROLE',
            message: 'Một hoặc nhiều vai trò không tồn tại.',
            details: [],
          });
        }
        await tx.userRole.deleteMany({ where: { userId } });
        await tx.userRole.createMany({
          data: roleRecords.map((role) => ({
            userId,
            roleId: role.id,
            branchId: dto.branchId ?? null,
          })),
        });
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          ...(dto.fullName ? { fullName: dto.fullName.trim() } : {}),
          ...(dto.status ? { status: dto.status } : {}),
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          updatedAt: true,
        },
      });
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'USER_UPDATED',
      entityType: 'user',
      entityId: userId,
      beforeData,
      afterData: {
        fullName: updated.fullName,
        status: updated.status,
        roles: dto.roles ?? beforeData.roles,
      },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }
}
