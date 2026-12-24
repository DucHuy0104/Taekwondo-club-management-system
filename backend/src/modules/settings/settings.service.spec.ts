import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { RecordStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AuthenticatedUser,
  RoleCode,
} from '../identity-access/constants/roles.enum';
import { SettingsService } from './settings.service';

describe('SettingsService (FR-03)', () => {
  let service: SettingsService;
  let prisma: {
    branch: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    systemSetting: {
      findMany: jest.Mock;
      update: jest.Mock;
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let auditService: { log: jest.Mock };

  const adminActor: AuthenticatedUser = {
    userId: 'admin-1',
    email: 'admin@taekwondo.local',
    phone: null,
    fullName: 'Chủ CLB',
    roles: [RoleCode.ADMIN],
    branchIds: [],
  };

  beforeEach(() => {
    prisma = {
      branch: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      systemSetting: {
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-1' }),
    };

    service = new SettingsService(
      prisma as unknown as PrismaService,
      auditService as unknown as AuditService,
    );
  });

  it('returns all 6 default global settings when database has missing keys', async () => {
    prisma.branch.findMany.mockResolvedValue([
      {
        id: 'b-1',
        code: 'CN-01',
        name: 'Cơ sở 1',
        address: 'Trung tâm',
        status: RecordStatus.active,
        createdAt: new Date(),
      },
    ]);
    prisma.systemSetting.findMany.mockResolvedValue([
      {
        id: 's-1',
        branchId: null,
        key: 'absence_alert_threshold',
        value: '4',
        valueType: 'number',
        description: 'Custom desc',
        updatedAt: new Date('2026-12-20T00:00:00.000Z'),
      },
    ]);

    const res = await service.getAll();

    expect(res.branches).toHaveLength(1);
    expect(res.settings).toHaveLength(6);
    expect(
      res.settings.find((s) => s.key === 'absence_alert_threshold')?.value,
    ).toBe('4');
    expect(
      res.settings.find((s) => s.key === 'absence_count_mode')?.value,
    ).toBe('unexcused_only');
    expect(
      res.settings.find((s) => s.key === 'min_independent_student_age')?.value,
    ).toBe('16');
    expect(
      res.settings.find((s) => s.key === 'billing_max_retries')?.value,
    ).toBe('3');
    expect(
      res.settings.find((s) => s.key === 'overdue_lock_days')?.value,
    ).toBe('30');
    expect(
      res.settings.find((s) => s.key === 'maintenance_mode')?.value,
    ).toBe('false');
  });

  it('rejects unknown setting key with 400 INVALID_SETTING_KEY', async () => {
    try {
      await service.updateSettings(
        { settings: [{ key: 'jwt_secret', value: 'hacked' }] },
        adminActor,
      );
      fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      expect((err as BadRequestException).getResponse()).toEqual(
        expect.objectContaining({ code: 'INVALID_SETTING_KEY' }),
      );
    }
  });

  it('rejects out-of-range or invalid setting value with 422 INVALID_SETTING_VALUE', async () => {
    const invalidPayloads = [
      { key: 'absence_alert_threshold', value: '0' },
      { key: 'absence_alert_threshold', value: '25' },
      { key: 'absence_alert_threshold', value: '3.5' },
      { key: 'absence_count_mode', value: 'invalid_mode' },
      { key: 'min_independent_student_age', value: '10' },
      { key: 'billing_max_retries', value: '11' },
      { key: 'overdue_lock_days', value: '3' },
      { key: 'maintenance_mode', value: 'yes' },
    ];

    for (const item of invalidPayloads) {
      try {
        await service.updateSettings({ settings: [item] }, adminActor);
        fail(`Expected UnprocessableEntityException for ${item.key}=${item.value}`);
      } catch (err) {
        expect(err).toBeInstanceOf(UnprocessableEntityException);
        expect((err as UnprocessableEntityException).getResponse()).toEqual(
          expect.objectContaining({ code: 'INVALID_SETTING_VALUE' }),
        );
      }
    }
  });

  it('updates valid settings atomically in transaction and writes SYSTEM_SETTINGS_UPDATED audit log', async () => {
    prisma.systemSetting.findMany
      .mockResolvedValueOnce([
        {
          id: 's-1',
          branchId: null,
          key: 'absence_alert_threshold',
          value: '3',
          valueType: 'number',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 's-1',
          branchId: null,
          key: 'absence_alert_threshold',
          value: '5',
          valueType: 'number',
          updatedAt: new Date(),
        },
        {
          id: 's-2',
          branchId: null,
          key: 'maintenance_mode',
          value: 'true',
          valueType: 'boolean',
          updatedAt: new Date(),
        },
      ]);

    const res = await service.updateSettings(
      {
        settings: [
          { key: 'absence_alert_threshold', value: '5' },
          { key: 'maintenance_mode', value: 'true' },
        ],
      },
      adminActor,
      '127.0.0.1',
    );

    expect(prisma.systemSetting.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 's-1' },
        data: { value: '5', valueType: 'number' },
      }),
    );
    expect(prisma.systemSetting.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          branchId: null,
          key: 'maintenance_mode',
          value: 'true',
        }),
      }),
    );
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SYSTEM_SETTINGS_UPDATED',
        entityType: 'system_setting',
        entityId: 'global',
        beforeData: {
          absence_alert_threshold: '3',
          maintenance_mode: 'false',
        },
        afterData: {
          absence_alert_threshold: '5',
          maintenance_mode: 'true',
        },
      }),
    );
    expect(res.settings.find((s) => s.key === 'maintenance_mode')?.value).toBe(
      'true',
    );
  });

  it('creates branch with normalized uppercase code, blocks duplicate code (409), and updates branch', async () => {
    prisma.branch.findUnique.mockResolvedValueOnce({ id: 'existing' });
    await expect(
      service.createBranch({ code: 'cn-01', name: 'Trùng' }, adminActor),
    ).rejects.toThrow(ConflictException);

    prisma.branch.findUnique.mockResolvedValueOnce(null);
    prisma.branch.create.mockResolvedValue({
      id: 'b-3',
      code: 'CN-03',
      name: 'Cơ sở 3',
      address: 'Quận 7',
      status: RecordStatus.active,
      createdAt: new Date(),
    });

    const created = await service.createBranch(
      { code: ' cn-03 ', name: ' Cơ sở 3 ', address: ' Quận 7 ' },
      adminActor,
      '127.0.0.1',
    );
    expect(created.branch.code).toBe('CN-03');
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'BRANCH_CREATED',
        entityType: 'branch',
        entityId: 'b-3',
      }),
    );

    prisma.branch.findUnique.mockResolvedValueOnce(null);
    await expect(
      service.updateBranch('missing-id', { name: 'X' }, adminActor),
    ).rejects.toThrow(NotFoundException);

    prisma.branch.findUnique.mockResolvedValueOnce({
      id: 'b-3',
      code: 'CN-03',
      name: 'Cơ sở 3',
      address: 'Quận 7',
      status: RecordStatus.active,
    });
    prisma.branch.update.mockResolvedValue({
      id: 'b-3',
      code: 'CN-03',
      name: 'Cơ sở 3 Mới',
      address: 'Quận 7',
      status: RecordStatus.inactive,
      createdAt: new Date(),
    });

    const updated = await service.updateBranch(
      'b-3',
      { name: 'Cơ sở 3 Mới', status: RecordStatus.inactive },
      adminActor,
    );
    expect(updated.branch.status).toBe(RecordStatus.inactive);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'BRANCH_UPDATED',
        entityType: 'branch',
        entityId: 'b-3',
      }),
    );
  });
});
