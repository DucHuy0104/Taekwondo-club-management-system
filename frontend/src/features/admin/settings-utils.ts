export type SettingKey =
  | 'absence_alert_threshold'
  | 'absence_count_mode'
  | 'min_independent_student_age'
  | 'billing_max_retries'
  | 'overdue_lock_days'
  | 'maintenance_mode';

export interface SettingDefinition {
  key: SettingKey;
  label: string;
  helperText: string;
  inputType: 'integer' | 'enum' | 'boolean';
  defaultValue: string;
  min?: number;
  max?: number;
  options?: Array<{ value: string; label: string }>;
}

export const CLUB_SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  {
    key: 'absence_alert_threshold',
    label: 'Ngưỡng cảnh báo vắng liên tiếp (buổi)',
    helperText:
      'Số buổi học vắng liên tiếp để hệ thống cảnh báo phụ huynh và Chủ CLB.',
    inputType: 'integer',
    defaultValue: '3',
    min: 1,
    max: 20,
  },
  {
    key: 'absence_count_mode',
    label: 'Chế độ đếm buổi vắng',
    helperText:
      'Quy định loại buổi vắng nào được cộng vào chuỗi vắng liên tiếp.',
    inputType: 'enum',
    defaultValue: 'unexcused_only',
    options: [
      { value: 'unexcused_only', label: 'Chỉ tính buổi vắng không phép' },
      {
        value: 'all_absences',
        label: 'Tính cả buổi vắng có phép và không phép',
      },
    ],
  },
  {
    key: 'min_independent_student_age',
    label: 'Tuổi tối thiểu cấp tài khoản học viên riêng',
    helperText:
      'Học viên từ độ tuổi này trở lên mới được cấp tài khoản đăng nhập độc lập.',
    inputType: 'integer',
    defaultValue: '16',
    min: 12,
    max: 25,
  },
  {
    key: 'billing_max_retries',
    label: 'Số lần nhắc nợ tối đa',
    helperText:
      'Số lượt nhắc thanh toán học phí trước khi chuyển sang trạng thái công nợ quá hạn.',
    inputType: 'integer',
    defaultValue: '3',
    min: 1,
    max: 10,
  },
  {
    key: 'overdue_lock_days',
    label: 'Số ngày quá hạn tự khóa tài khoản',
    helperText:
      'Số ngày kể từ hạn đóng học phí để hệ thống tự động khóa tài khoản học viên.',
    inputType: 'integer',
    defaultValue: '30',
    min: 7,
    max: 180,
  },
  {
    key: 'maintenance_mode',
    label: 'Chế độ bảo trì hệ thống',
    helperText:
      'Hiển thị trạng thái bảo trì khi CLB cần tạm dừng thao tác để cập nhật dữ liệu.',
    inputType: 'boolean',
    defaultValue: 'false',
  },
];

export function buildSettingsDraft(
  records: Array<{ key: string; value: string }>,
): Record<SettingKey, string> {
  const byKey = new Map(records.map((item) => [item.key, item.value]));
  return {
    absence_alert_threshold:
      byKey.get('absence_alert_threshold') ?? '3',
    absence_count_mode:
      byKey.get('absence_count_mode') ?? 'unexcused_only',
    min_independent_student_age:
      byKey.get('min_independent_student_age') ?? '16',
    billing_max_retries:
      byKey.get('billing_max_retries') ?? '3',
    overdue_lock_days:
      byKey.get('overdue_lock_days') ?? '30',
    maintenance_mode:
      byKey.get('maintenance_mode') ?? 'false',
  };
}

export function validateSettingsDraft(
  draft: Record<SettingKey, string>,
): Partial<Record<SettingKey, string>> {
  const errors: Partial<Record<SettingKey, string>> = {};

  for (const def of CLUB_SETTING_DEFINITIONS) {
    const raw = (draft[def.key] ?? '').trim();
    if (def.inputType === 'integer') {
      if (!/^-?\d+$/.test(raw)) {
        errors[def.key] = `${def.label} phải là số nguyên.`;
        continue;
      }
      const num = Number(raw);
      if (
        (def.min !== undefined && num < def.min) ||
        (def.max !== undefined && num > def.max)
      ) {
        errors[def.key] = `${def.label} phải nằm trong khoảng ${def.min} đến ${def.max}.`;
      }
    } else if (def.inputType === 'enum') {
      const validValues = new Set(def.options?.map((o) => o.value) ?? []);
      if (!validValues.has(raw)) {
        errors[def.key] = `Vui lòng chọn giá trị hợp lệ cho ${def.label}.`;
      }
    } else if (def.inputType === 'boolean') {
      if (raw !== 'true' && raw !== 'false') {
        errors[def.key] = `Giá trị của ${def.label} không hợp lệ.`;
      }
    }
  }

  return errors;
}
