import { describe, expect, it } from 'vitest';
import {
  formatAuditActionVn,
  summarizeClasses,
  summarizeStudents,
} from './overview-utils';

describe('overview-utils', () => {
  it('summarizes student counts and belt distribution excluding archived students', () => {
    const stats = summarizeStudents([
      {
        id: '1',
        studentCode: 'VS-1',
        fullName: 'A',
        dateOfBirth: '2015-01-01',
        age: 11,
        gender: 'male',
        phone: null,
        healthNote: null,
        consentGuardianAt: '2026-12-01T00:00:00Z',
        status: 'active',
        createdAt: '2026-12-01T00:00:00Z',
        currentBelt: { id: 'b1', code: 'WHITE', name: 'Đai Trắng', colorHex: '#F8FAFC' },
      },
      {
        id: '2',
        studentCode: 'VS-2',
        fullName: 'B',
        dateOfBirth: '2014-01-01',
        age: 12,
        gender: 'female',
        phone: null,
        healthNote: null,
        consentGuardianAt: null,
        status: 'pending',
        createdAt: '2026-12-02T00:00:00Z',
        currentBelt: { id: 'b2', code: 'YELLOW', name: 'Đai Vàng', colorHex: '#FACC15' },
      },
      {
        id: '3',
        studentCode: 'VS-3',
        fullName: 'C',
        dateOfBirth: '2013-01-01',
        age: 13,
        gender: 'male',
        phone: null,
        healthNote: null,
        consentGuardianAt: null,
        status: 'archived',
        createdAt: '2026-12-03T00:00:00Z',
        currentBelt: { id: 'b1', code: 'WHITE', name: 'Đai Trắng', colorHex: '#F8FAFC' },
      },
    ]);

    expect(stats.total).toBe(3);
    expect(stats.active).toBe(1);
    expect(stats.pendingOrTrial).toBe(1);
    expect(stats.archived).toBe(1);
    expect(stats.beltDistribution).toHaveLength(2);
    expect(stats.beltDistribution[0].percent).toBe(50);
  });

  it('summarizes class occupancy and waiting list totals', () => {
    const stats = summarizeClasses([
      {
        id: 'c1',
        code: 'CLS-1',
        name: 'Lớp 1',
        targetGroup: null,
        maxCapacity: 20,
        colorHex: '#2563EB',
        status: 'open',
        branch: { id: 'b1', code: 'CN-01', name: 'Cơ sở 1' },
        activeEnrollmentCount: 15,
        waitingListCount: 0,
        schedules: [],
      },
      {
        id: 'c2',
        code: 'CLS-2',
        name: 'Lớp 2',
        targetGroup: null,
        maxCapacity: 10,
        colorHex: '#16A34A',
        status: 'active',
        branch: { id: 'b1', code: 'CN-01', name: 'Cơ sở 1' },
        activeEnrollmentCount: 10,
        waitingListCount: 3,
        schedules: [],
      },
    ]);

    expect(stats.activeClasses).toBe(2);
    expect(stats.totalEnrolled).toBe(25);
    expect(stats.totalCapacity).toBe(30);
    expect(stats.occupancyPercent).toBe(83);
    expect(stats.totalWaitlisted).toBe(3);
  });

  it('maps audit actions to readable Vietnamese labels', () => {
    expect(formatAuditActionVn('PAYMENT_RECORDED')).toBe('Ghi nhận thu học phí');
    expect(formatAuditActionVn('WAITING_LIST_PROMOTED')).toBe(
      'Đưa từ danh sách chờ vào lớp',
    );
    expect(formatAuditActionVn('SESSION_UPDATED')).toBe('Cập nhật buổi học');
    expect(formatAuditActionVn('ATTENDANCE_RECORDED')).toBe('Điểm danh buổi học');
    expect(formatAuditActionVn('ABSENCE_ALERT_TRIGGERED')).toBe(
      'Cảnh báo vắng liên tiếp',
    );
    expect(formatAuditActionVn('SETTINGS_UPDATED')).toBe(
      'Cập nhật cài đặt hệ thống',
    );
    expect(formatAuditActionVn('BRANCH_CREATED')).toBe('Thêm chi nhánh / cơ sở');
    expect(formatAuditActionVn('FAMILY_CREATED')).toBe('Tạo tài khoản gia đình');
    expect(formatAuditActionVn('STUDENT_ACCOUNT_PROVISIONED')).toBe(
      'Cấp tài khoản học viên',
    );
    expect(formatAuditActionVn('STUDENT_ACCOUNT_CREATED')).toBe(
      'Cấp tài khoản học viên',
    );
    expect(formatAuditActionVn('PUBLIC_REGISTRATION_SUBMITTED')).toBe(
      'Đăng ký học / tập thử trực tuyến',
    );
    expect(formatAuditActionVn('UNKNOWN_ACTION')).toBe('UNKNOWN_ACTION');
  });
});
