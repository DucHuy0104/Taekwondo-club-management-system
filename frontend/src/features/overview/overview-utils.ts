import { TrainingClassItem } from '@/features/classes/api';
import { StudentItem } from '@/features/students/api';

export interface BeltDistributionItem {
  name: string;
  colorHex: string;
  count: number;
  percent: number;
}

export interface StudentSummaryStats {
  total: number;
  active: number;
  pendingOrTrial: number;
  onHold: number;
  locked: number;
  archived: number;
  beltDistribution: BeltDistributionItem[];
}

export interface ClassSummaryStats {
  totalClasses: number;
  activeClasses: number;
  totalEnrolled: number;
  totalCapacity: number;
  occupancyPercent: number;
  totalWaitlisted: number;
}

const AUDIT_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: 'Đăng nhập hệ thống',
  AUTH_LOGOUT: 'Đăng xuất',
  USER_CREATED: 'Tạo tài khoản mới',
  USER_UPDATED: 'Cập nhật tài khoản',
  STUDENT_CREATED: 'Tiếp nhận võ sinh mới',
  STUDENT_UPDATED: 'Cập nhật hồ sơ võ sinh',
  STUDENT_ARCHIVED: 'Lưu trữ hồ sơ võ sinh',
  STUDENT_ACCOUNT_PROVISIONED: 'Cấp tài khoản học viên',
  STUDENT_ACCOUNT_CREATED: 'Cấp tài khoản học viên',
  PUBLIC_REGISTRATION_SUBMITTED: 'Đăng ký học / tập thử trực tuyến',
  FAMILY_CREATED: 'Tạo tài khoản gia đình',
  FAMILY_UPDATED: 'Cập nhật tài khoản gia đình',
  FAMILY_ACCOUNT_CREATED: 'Tạo tài khoản gia đình',
  FAMILY_ACCOUNT_UPDATED: 'Cập nhật tài khoản gia đình',
  INSTRUCTOR_CREATED: 'Thêm hồ sơ HLV',
  INSTRUCTOR_UPDATED: 'Cập nhật hồ sơ HLV',
  CLASS_CREATED: 'Mở lớp học mới',
  CLASS_UPDATED: 'Cập nhật lớp học',
  CLASS_SCHEDULES_UPDATED: 'Cập nhật lịch học tuần',
  STUDENT_ENROLLED: 'Ghi danh vào lớp',
  STUDENT_WAITLISTED: 'Thêm vào danh sách chờ',
  WAITING_LIST_PROMOTED: 'Đưa từ danh sách chờ vào lớp',
  STUDENT_TRANSFERRED: 'Chuyển lớp võ sinh',
  CLASS_SESSIONS_GENERATED: 'Sinh lịch buổi học',
  SESSION_UPDATED: 'Cập nhật buổi học',
  CLASS_SESSION_UPDATED: 'Cập nhật buổi học',
  ATTENDANCE_RECORDED: 'Điểm danh buổi học',
  ATTENDANCE_LATE_CHECKIN: 'Điểm danh bù (đi trễ)',
  ABSENCE_ALERT_TRIGGERED: 'Cảnh báo vắng liên tiếp',
  SETTINGS_UPDATED: 'Cập nhật cài đặt hệ thống',
  SYSTEM_SETTINGS_UPDATED: 'Cập nhật cài đặt hệ thống',
  BRANCH_CREATED: 'Thêm chi nhánh / cơ sở',
  BRANCH_UPDATED: 'Cập nhật chi nhánh / cơ sở',
  TUITION_PLAN_CREATED: 'Tạo gói học phí',
  TUITION_PLAN_UPDATED: 'Cập nhật gói học phí',
  SUBSCRIPTION_ASSIGNED: 'Gán gói học cho võ sinh',
  INVOICE_CREATED: 'Lập hóa đơn học phí',
  MONTHLY_INVOICES_GENERATED: 'Phát hành hóa đơn tháng',
  INVOICE_VOIDED: 'Hủy hóa đơn',
  PAYMENT_RECORDED: 'Ghi nhận thu học phí',
};

export function formatAuditActionVn(action: string): string {
  return AUDIT_ACTION_LABELS[action] || action;
}

export function summarizeStudents(students: StudentItem[]): StudentSummaryStats {
  let active = 0;
  let pendingOrTrial = 0;
  let onHold = 0;
  let locked = 0;
  let archived = 0;

  const beltCounts = new Map<string, { name: string; colorHex: string; count: number }>();

  for (const s of students) {
    if (s.status === 'active') active += 1;
    else if (s.status === 'pending' || s.status === 'trial') pendingOrTrial += 1;
    else if (s.status === 'on_hold') onHold += 1;
    else if (s.status === 'locked') locked += 1;
    else if (s.status === 'archived') archived += 1;

    if (s.status !== 'archived') {
      const beltName = s.currentBelt?.name || 'Chưa phân đai';
      const beltColor = s.currentBelt?.colorHex || '#94A3B8';
      const prev = beltCounts.get(beltName);
      if (prev) {
        prev.count += 1;
      } else {
        beltCounts.set(beltName, { name: beltName, colorHex: beltColor, count: 1 });
      }
    }
  }

  const nonArchivedTotal = students.length - archived;
  const beltDistribution: BeltDistributionItem[] = Array.from(beltCounts.values())
    .sort((a, b) => b.count - a.count)
    .map((item) => ({
      ...item,
      percent:
        nonArchivedTotal > 0
          ? Math.round((item.count / nonArchivedTotal) * 100)
          : 0,
    }));

  return {
    total: students.length,
    active,
    pendingOrTrial,
    onHold,
    locked,
    archived,
    beltDistribution,
  };
}

export function summarizeClasses(classes: TrainingClassItem[]): ClassSummaryStats {
  let activeClasses = 0;
  let totalEnrolled = 0;
  let totalCapacity = 0;
  let totalWaitlisted = 0;

  for (const cls of classes) {
    if (cls.status === 'open' || cls.status === 'active') {
      activeClasses += 1;
    }
    totalEnrolled += cls.activeEnrollmentCount;
    totalCapacity += cls.maxCapacity;
    totalWaitlisted += cls.waitingListCount;
  }

  const occupancyPercent =
    totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;

  return {
    totalClasses: classes.length,
    activeClasses,
    totalEnrolled,
    totalCapacity,
    occupancyPercent,
    totalWaitlisted,
  };
}
