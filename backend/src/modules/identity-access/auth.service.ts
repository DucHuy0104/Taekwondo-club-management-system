import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, RoleCode } from './constants/roles.enum';
import { LoginDto } from './dto/login.dto';
import { LoginRateLimiterService } from './services/login-rate-limiter.service';
import { JwtPayload } from './strategies/jwt.strategy';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly rateLimiter: LoginRateLimiterService,
    private readonly auditService: AuditService,
  ) {}

  async login(dto: LoginDto, ipAddress?: string | null) {
    const normalizedId = dto.identifier.trim().toLowerCase();
    const rateLimitKey = `${normalizedId}:${ipAddress || 'unknown'}`;

    this.rateLimiter.assertAllowed(rateLimitKey);

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedId }, { phone: dto.identifier.trim() }],
      },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user) {
      this.rateLimiter.recordFailure(rateLimitKey);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Thông tin đăng nhập không chính xác.',
        details: [],
      });
    }

    if (user.status === 'locked') {
      throw new ForbiddenException({
        code: 'ACCOUNT_LOCKED',
        message: 'Tài khoản đang bị khóa. Vui lòng liên hệ quản trị viên.',
        details: [],
      });
    }

    if (user.status !== 'active') {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Tài khoản hiện không hoạt động.',
        details: [],
      });
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      this.rateLimiter.recordFailure(rateLimitKey);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Thông tin đăng nhập không chính xác.',
        details: [],
      });
    }

    this.rateLimiter.reset(rateLimitKey);

    const roles = Array.from(
      new Set(user.userRoles.map((ur) => ur.role.code as RoleCode)),
    );
    const branchIds = Array.from(
      new Set(
        user.userRoles
          .map((ur) => ur.branchId)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    const tokens = await this.issueTokens(user.id, roles, branchIds);

    await this.auditService.log({
      actorId: user.id,
      actorRole: roles[0] ?? null,
      action: 'AUTH_LOGIN',
      entityType: 'user',
      entityId: user.id,
      afterData: { roles },
      ipAddress: ipAddress ?? null,
    });

    return {
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        roles,
        branchIds,
      },
      ...tokens,
    };
  }

  async refresh(refreshToken?: string) {
    if (!refreshToken) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_MISSING',
        message: 'Thiếu refresh token.',
        details: [],
      });
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret:
          this.configService.get<string>('JWT_REFRESH_SECRET') ||
          'dev_refresh_secret_do_not_use_in_prod',
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token không hợp lệ hoặc đã hết hạn.',
        details: [],
      });
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN_TYPE',
        message: 'Loại token không hợp lệ.',
        details: [],
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
    });

    if (!user || user.status !== 'active') {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Tài khoản không khả dụng.',
        details: [],
      });
    }

    const roles = Array.from(
      new Set(user.userRoles.map((ur) => ur.role.code as RoleCode)),
    );
    const branchIds = Array.from(
      new Set(
        user.userRoles
          .map((ur) => ur.branchId)
          .filter((id): id is string => Boolean(id)),
      ),
    );

    return this.issueTokens(user.id, roles, branchIds);
  }

  async logout(user: AuthenticatedUser, ipAddress?: string | null) {
    await this.auditService.log({
      actorId: user.userId,
      actorRole: user.roles[0] ?? null,
      action: 'AUTH_LOGOUT',
      entityType: 'user',
      entityId: user.userId,
      ipAddress: ipAddress ?? null,
    });

    return { message: 'Đăng xuất thành công.' };
  }

  private async issueTokens(
    userId: string,
    roles: RoleCode[],
    branchIds: string[],
  ) {
    const accessSecret =
      this.configService.get<string>('JWT_ACCESS_SECRET') ||
      'dev_access_secret_do_not_use_in_prod';
    const refreshSecret =
      this.configService.get<string>('JWT_REFRESH_SECRET') ||
      'dev_refresh_secret_do_not_use_in_prod';
    const accessExpiresIn =
      this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') || '15m';
    const refreshExpiresIn =
      this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') || '7d';

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, type: 'access', roles, branchIds },
        { secret: accessSecret, expiresIn: accessExpiresIn },
      ),
      this.jwtService.signAsync(
        { sub: userId, type: 'refresh', roles, branchIds },
        { secret: refreshSecret, expiresIn: refreshExpiresIn },
      ),
    ]);

    return { accessToken, refreshToken };
  }
}
