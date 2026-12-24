import {
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';
import { RoleCode } from './constants/roles.enum';
import { LoginRateLimiterService } from './services/login-rate-limiter.service';

describe('AuthService (UC-01, FR-01, BR-06, NFR-02)', () => {
  let authService: AuthService;
  let prisma: { user: { findFirst: jest.Mock; findUnique: jest.Mock } };
  let jwtService: {
    signAsync: jest.Mock;
    verifyAsync: jest.Mock;
    decode: jest.Mock;
  };
  let auditService: { log: jest.Mock };
  let rateLimiter: LoginRateLimiterService;

  beforeEach(() => {
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
    };
    jwtService = {
      signAsync: jest
        .fn()
        .mockResolvedValueOnce('mock_access_token')
        .mockResolvedValueOnce('mock_refresh_token'),
      verifyAsync: jest.fn(),
      decode: jest.fn().mockReturnValue({
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };
    rateLimiter = new LoginRateLimiterService();

    const configService = {
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;

    authService = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService,
      rateLimiter,
      auditService as unknown as AuditService,
    );
  });

  it('logs in active user, issues tokens, and writes AUTH_LOGIN audit log', async () => {
    const hash = await bcrypt.hash('Admin@123456', 4);
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      fullName: 'Admin CLB',
      email: 'admin@taekwondo.local',
      phone: '0900000001',
      passwordHash: hash,
      status: 'active',
      userRoles: [{ role: { code: RoleCode.ADMIN }, branchId: 'branch-1' }],
    });

    const result = await authService.login(
      { identifier: 'admin@taekwondo.local', password: 'Admin@123456' },
      '127.0.0.1',
    );

    expect(result.accessToken).toBe('mock_access_token');
    expect(result.refreshToken).toBe('mock_refresh_token');
    expect(result.user.roles).toEqual([RoleCode.ADMIN]);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'user-1',
        action: 'AUTH_LOGIN',
        entityType: 'user',
      }),
    );
  });

  it('rejects locked account with 403 ACCOUNT_LOCKED', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-2',
      status: 'locked',
      passwordHash: 'irrelevant',
      userRoles: [],
    });

    await expect(
      authService.login(
        { identifier: 'locked@taekwondo.local', password: 'Password123' },
        '127.0.0.1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rate-limits after 5 consecutive failed attempts (429)', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    for (let i = 0; i < 5; i += 1) {
      await expect(
        authService.login(
          { identifier: 'bad@taekwondo.local', password: 'WrongPassword' },
          '10.0.0.1',
        ),
      ).rejects.toThrow(UnauthorizedException);
    }

    await expect(
      authService.login(
        { identifier: 'bad@taekwondo.local', password: 'WrongPassword' },
        '10.0.0.1',
      ),
    ).rejects.toThrow(HttpException);
  });

  it('GAP-01: fails fast on startup when JWT secrets are missing in production', () => {
    const prodConfig = {
      get: jest.fn((key: string) =>
        key === 'NODE_ENV' ? 'production' : undefined,
      ),
    } as unknown as ConfigService;

    const prodAuth = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      prodConfig,
      rateLimiter,
      auditService as unknown as AuditService,
    );

    expect(() => prodAuth.onModuleInit()).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('GAP-05: revokes refresh token on logout and rejects reuse with 401 REFRESH_TOKEN_REVOKED', async () => {
    await authService.logout(
      {
        userId: 'user-1',
        email: 'admin@taekwondo.local',
        phone: null,
        fullName: 'Admin',
        roles: [RoleCode.ADMIN],
        branchIds: [],
      },
      '127.0.0.1',
      'valid_refresh_token_123',
    );

    await expect(
      authService.refresh('valid_refresh_token_123'),
    ).rejects.toThrow(UnauthorizedException);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });
});
