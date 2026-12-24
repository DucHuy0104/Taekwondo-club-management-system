import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuthenticatedUser, RoleCode } from '../constants/roles.enum';
import { resolveJwtSecret } from '../utils/jwt-config.util';

export interface JwtPayload {
  sub: string;
  type: 'access' | 'refresh';
  roles: RoleCode[];
  branchIds: string[];
}

function extractJwtFromCookieOrHeader(req: Request): string | null {
  const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
  if (cookies && typeof cookies.access_token === 'string' && cookies.access_token) {
    return cookies.access_token;
  }
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: extractJwtFromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(configService, 'JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access') {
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

    if (!user) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Tài khoản không tồn tại.',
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

    return {
      userId: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      roles,
      branchIds,
    };
  }
}
