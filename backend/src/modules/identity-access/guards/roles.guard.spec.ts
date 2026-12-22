import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from '../constants/roles.enum';
import { RolesGuard } from './roles.guard';

function createMockContext(userRoles?: RoleCode[]): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({
        user: userRoles
          ? {
              userId: 'u-1',
              email: 'test@taekwondo.local',
              phone: null,
              fullName: 'Test User',
              roles: userRoles,
              branchIds: [],
            }
          : undefined,
      }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard (RBAC - BR-07, BR-08)', () => {
  let reflector: Reflector;
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('allows access when route has no required roles', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(createMockContext([RoleCode.PARENT]))).toBe(true);
  });

  it('allows access when user has required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([RoleCode.ADMIN]);
    expect(guard.canActivate(createMockContext([RoleCode.ADMIN]))).toBe(true);
  });

  it('throws 403 INSUFFICIENT_PERMISSION when user lacks required role', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([RoleCode.ADMIN]);
    expect(() =>
      guard.canActivate(createMockContext([RoleCode.INSTRUCTOR])),
    ).toThrow(ForbiddenException);
  });
});
