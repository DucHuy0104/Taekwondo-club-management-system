import {
  BadRequestException,
  ConflictException,
  Injectable,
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
import {
  CreateBranchDto,
  UpdateBranchDto,
  UpdateSettingsDto,
} from './dto/settings.dto';

export type GlobalSettingKey =
  | 'absence_alert_threshold'
  | 'absence_count_mode'
  | 'min_independent_student_age'
  | 'billing_max_retries'
  | 'overdue_lock_days'
  | 'maintenance_mode';

interface SettingDefinition {
  key: GlobalSettingKey;
  defaultValue: string;
  valueType: 'number' | 'string' | 'boolean';
  description: string;
  validate: (value: string) => boolean;
  validationHint: string;
}

const INTEGER_REGEX = /^\d+$/;

function isIntegerInRange(value: string, min: number, max: number): boolean {
  if (!INTEGER_REGEX.test(value)) {
    return false;
  }
  const num = Number(value);
  return Number.isInteger(num) && num >= min && num <= max;
}

export const GLOBAL_SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  {
    key: 'absence_alert_threshold',
    defaultValue: '3',
    valueType: 'number',
    description: 'Số buổi vắng liên tiếp để kích hoạt cảnh báo phụ huynh',
    validate: (value) => isIntegerInRange(value, 1, 20),
    validationHint: 'Phải là số nguyên từ 1 đến 20.',
  },
  {
    key: 'absence_count_mode',
    defaultValue: 'unexcused_only',
    valueType: 'string',
    description: 'Chế độ đếm buổi vắng vào chuỗi cảnh báo',
    validate: (value) =>
      value === 'unexcused_only' || value === 'all_absences',
    validationHint: 'Chỉ chấp nhận unexcused_only hoặc all_absences.',
  },
  {
    key: 'min_independent_student_age',
    defaultValue: '16',
    valueType: 'number',
    description: 'Độ tuổi tối thiểu được cấp tài khoản học viên độc lập',
    validate: (value) => isIntegerInRange(value, 12, 25),
    validationHint: 'Phải là số nguyên từ 12 đến 25.',
  },
  {
    key: 'billing_max_retries',
    defaultValue: '3',
    valueType: 'number',
    description: 'Số lần nhắc/thử thu phí trước khi chuyển công nợ',
    validate: (value) => isIntegerInRange(value, 1, 10),
    validationHint: 'Phải là số nguyên từ 1 đến 10.',
  },
  {
    key: 'overdue_lock_days',
    defaultValue: '30',
    valueType: 'number',
    description: 'Số ngày quá hạn hóa đơn trước khi khóa tài khoản học viên',
    validate: (value) => isIntegerInRange(value, 7, 180),
    validationHint: 'Phải là số nguyên từ 7 đến 180.',
  },
  {
    key: 'maintenance_mode',
    defaultValue: 'false',
    valueType: 'boolean',
    description: 'Bật hoặc tắt chế độ bảo trì hệ thống',
    validate: (value) => value === 'true' || value === 'false',
    validationHint: 'Chỉ chấp nhận true hoặc false.',
  },
] as const;

const SETTING_DEF_BY_KEY = new Map<string, SettingDefinition>(
  GLOBAL_SETTING_DEFINITIONS.map((def) => [def.key, def]),
);

const ALLOWED_KEYS: GlobalSettingKey[] = GLOBAL_SETTING_DEFINITIONS.map(
  (def) => def.key,
);

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getAll() {
    const [branches, settings] = await Promise.all([
      this.prisma.branch.findMany({
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
          address: true,
          status: true,
          createdAt: true,
        },
      }),
      this.loadGlobalSettings(),
    ]);

    return { branches, settings };
  }

  async updateSettings(
    dto: UpdateSettingsDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const normalizedItems: Array<{
      def: SettingDefinition;
      key: GlobalSettingKey;
      value: string;
    }> = [];
    const seenKeys = new Set<string>();

    for (const item of dto.settings) {
      const key = item.key.trim();
      const value = item.value.trim();

      const def = SETTING_DEF_BY_KEY.get(key);
      if (!def) {
        throw new BadRequestException({
          code: 'INVALID_SETTING_KEY',
          message: `Khóa cấu hình "${key}" không hợp lệ hoặc không được phép chỉnh sửa.`,
          details: [{ key }],
        });
      }

      if (seenKeys.has(key)) {
        throw new BadRequestException({
          code: 'DUPLICATE_SETTING_KEY',
          message: `Khóa cấu hình "${key}" bị trùng lặp trong yêu cầu.`,
          details: [{ key }],
        });
      }
      seenKeys.add(key);

      if (!def.validate(value)) {
        throw new UnprocessableEntityException({
          code: 'INVALID_SETTING_VALUE',
          message: `Giá trị cấu hình cho "${key}" không hợp lệ. ${def.validationHint}`,
          details: [{ key, value, hint: def.validationHint }],
        });
      }

      normalizedItems.push({ def, key: def.key, value });
    }

    const { beforeData, afterData } = await this.prisma.$transaction(
      async (tx) => {
        const existingRows = await tx.systemSetting.findMany({
          where: {
            branchId: null,
            key: { in: normalizedItems.map((i) => i.key) },
          },
        });
        const existingByKey = new Map(existingRows.map((row) => [row.key, row]));

        const before: Record<string, string> = {};
        const after: Record<string, string> = {};

        for (const item of normalizedItems) {
          const existing = existingByKey.get(item.key);
          before[item.key] = existing?.value ?? item.def.defaultValue;
          after[item.key] = item.value;

          if (existing) {
            await tx.systemSetting.update({
              where: { id: existing.id },
              data: {
                value: item.value,
                valueType: item.def.valueType,
              },
            });
          } else {
            await tx.systemSetting.create({
              data: {
                branchId: null,
                key: item.key,
                value: item.value,
                valueType: item.def.valueType,
                description: item.def.description,
              },
            });
          }
        }

        return { beforeData: before, afterData: after };
      },
    );

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'SYSTEM_SETTINGS_UPDATED',
      entityType: 'system_setting',
      entityId: 'global',
      beforeData,
      afterData,
      ipAddress: ipAddress ?? null,
    });

    const settings = await this.loadGlobalSettings();

    return {
      settings,
      message: 'Đã cập nhật cấu hình hệ thống thành công.',
    };
  }

  async createBranch(
    dto: CreateBranchDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const code = dto.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code)) {
      throw new BadRequestException({
        code: 'INVALID_BRANCH_CODE',
        message:
          'Mã chi nhánh chỉ gồm chữ in hoa, số, dấu gạch ngang/dưới (2-32 ký tự).',
        details: [{ field: 'code' }],
      });
    }

    const duplicate = await this.prisma.branch.findUnique({
      where: { code },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException({
        code: 'BRANCH_CODE_EXISTS',
        message: `Mã chi nhánh "${code}" đã tồn tại trong hệ thống.`,
        details: [{ field: 'code', value: code }],
      });
    }

    const branch = await this.prisma.branch.create({
      data: {
        code,
        name: dto.name.trim(),
        address: dto.address?.trim() || null,
        status: dto.status ?? RecordStatus.active,
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        status: true,
        createdAt: true,
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'BRANCH_CREATED',
      entityType: 'branch',
      entityId: branch.id,
      afterData: {
        code: branch.code,
        name: branch.name,
        address: branch.address,
        status: branch.status,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      branch,
      message: 'Đã tạo chi nhánh mới thành công.',
    };
  }

  async updateBranch(
    id: string,
    dto: UpdateBranchDto,
    actor: AuthenticatedUser,
    ipAddress?: string | null,
  ) {
    const existing = await this.prisma.branch.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'BRANCH_NOT_FOUND',
        message: 'Không tìm thấy chi nhánh.',
        details: [],
      });
    }

    const branch = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.address !== undefined
          ? { address: dto.address?.trim() || null }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      select: {
        id: true,
        code: true,
        name: true,
        address: true,
        status: true,
        createdAt: true,
      },
    });

    await this.auditService.log({
      actorId: actor.userId,
      actorRole: actor.roles[0] ?? RoleCode.ADMIN,
      action: 'BRANCH_UPDATED',
      entityType: 'branch',
      entityId: id,
      beforeData: {
        name: existing.name,
        address: existing.address,
        status: existing.status,
      },
      afterData: {
        name: branch.name,
        address: branch.address,
        status: branch.status,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      branch,
      message: 'Đã cập nhật thông tin chi nhánh thành công.',
    };
  }

  private async loadGlobalSettings() {
    const rows = await this.prisma.systemSetting.findMany({
      where: {
        branchId: null,
        key: { in: ALLOWED_KEYS },
      },
    });
    const rowByKey = new Map(rows.map((row) => [row.key, row]));

    return GLOBAL_SETTING_DEFINITIONS.map((def) => {
      const row = rowByKey.get(def.key);
      return {
        key: def.key,
        value: row?.value ?? def.defaultValue,
        valueType: def.valueType,
        description: row?.description ?? def.description,
        updatedAt: row?.updatedAt ?? null,
      };
    });
  }
}
