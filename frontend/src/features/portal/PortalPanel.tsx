'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { formatDateVn, formatVnd } from '@/shared/utils/format';
import { AuthUser } from '@/features/auth/api';
import {
  fetchStudentAttendanceHistory,
  StudentAttendanceHistoryResponse,
} from '@/features/attendance/api';
import {
  cleanPersonDisplayName,
  extractVnDateKey,
  formatAttendanceStatusVn,
  formatSessionDateWithWeekdayVn,
  formatSessionStatusVn,
  formatTimeVn,
  getVnDateString,
  AttendanceStatus,
  SessionStatus,
} from '@/features/attendance/attendance-utils';
import { fetchInvoices, InvoiceItem } from '@/features/billing/api';
import {
  INVOICE_STATUS_LABELS,
  INVOICE_TYPE_LABELS,
  InvoiceStatus,
} from '@/features/billing/billing-utils';
import {
  ClassSessionItem,
  fetchClasses,
  fetchClassSessions,
  TrainingClassItem,
} from '@/features/classes/api';
import { formatDayOfWeekVn } from '@/features/classes/class-utils';
import { fetchStudents, StudentItem, StudentStatus } from '@/features/students/api';

export type PortalSection = 'overview' | 'portal-schedule' | 'portal-billing';

interface PortalPanelProps {
  user: AuthUser;
  activeSection: PortalSection;
  onNavigateSection: (section: PortalSection) => void;
}

interface PortalSessionView extends ClassSessionItem {
  classId: string;
  className: string;
  classCode: string;
  colorHex: string;
}

const STUDENT_STATUS_LABELS: Record<StudentStatus, string> = {
  pending: 'Chờ duyệt',
  trial: 'Tập thử',
  active: 'Đang học',
  on_hold: 'Bảo lưu',
  locked: 'Đang khóa',
  archived: 'Đã lưu trữ',
};

const ATTENDANCE_BADGE_STYLES: Record<AttendanceStatus, string> = {
  present: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  late: 'border-amber-200 bg-amber-50 text-amber-900',
  absent_excused: 'border-sky-200 bg-sky-50 text-sky-800',
  absent_unexcused: 'border-red-200 bg-red-50 text-red-700',
};

const SESSION_BADGE_STYLES: Record<SessionStatus, string> = {
  scheduled: 'border-amber-200 bg-amber-50 text-amber-800',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  cancelled_by_club: 'border-red-200 bg-red-50 text-red-700',
};

const INVOICE_DOT_STYLES: Record<InvoiceStatus, { dot: string; text: string }> =
  {
    paid: { dot: 'bg-emerald-600', text: 'text-emerald-700' },
    partial: { dot: 'bg-amber-500', text: 'text-amber-700' },
    unpaid: { dot: 'bg-slate-400', text: 'text-slate-700' },
    overdue: { dot: 'bg-red-600', text: 'text-red-700' },
    void: { dot: 'bg-slate-300', text: 'text-slate-400' },
  };

export function PortalPanel({
  user,
  activeSection,
  onNavigateSection,
}: PortalPanelProps) {
  const isParent = user.roles.includes('PARENT');

  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(
    null,
  );
  const [billingAllChildren, setBillingAllChildren] = useState(false);

  const [classes, setClasses] = useState<TrainingClassItem[]>([]);
  const [sessions, setSessions] = useState<PortalSessionView[]>([]);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);

  const [attendance, setAttendance] =
    useState<StudentAttendanceHistoryResponse | null>(null);
  const [attendancePage, setAttendancePage] = useState(1);
  const [loadingAttendance, setLoadingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPortalBase = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [studentsRes, invoicesRes] = await Promise.all([
        fetchStudents({ page: 1, pageSize: 50 }),
        fetchInvoices().catch(() => ({ items: [] as InvoiceItem[] })),
      ]);

      setStudents(studentsRes.items);
      setInvoices(invoicesRes.items);

      if (studentsRes.items.length > 0) {
        setSelectedStudentId((prev) =>
          prev && studentsRes.items.some((s) => s.id === prev)
            ? prev
            : studentsRes.items[0].id,
        );
      } else {
        setSelectedStudentId(null);
        setClasses([]);
        setSessions([]);
      }
    } catch (err) {
      setError(
        formatApiError(
          err,
          'Không thể tải dữ liệu học tập và học phí. Vui lòng thử lại.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalBase();
  }, [loadPortalBase]);

  // Reset "all family invoices" mode when leaving Billing tab so Overview & Schedule stay strictly scoped to the selected child
  useEffect(() => {
    if (activeSection !== 'portal-billing') {
      setBillingAllChildren(false);
    }
  }, [activeSection]);

  // Load classes & upcoming sessions scoped strictly to the selected child
  useEffect(() => {
    if (!selectedStudentId) {
      setClasses([]);
      setSessions([]);
      return;
    }

    let active = true;
    setLoadingSchedule(true);

    fetchClasses({ studentId: selectedStudentId })
      .then(async (classesRes) => {
        if (!active) return;
        const scopedClasses = classesRes.items.filter(
          (cls) =>
            !Array.isArray(cls.enrolledStudentIds) ||
            cls.enrolledStudentIds.includes(selectedStudentId),
        );
        setClasses(scopedClasses);

        if (scopedClasses.length === 0) {
          setSessions([]);
          return;
        }

        const sessionResults = await Promise.all(
          scopedClasses.map(async (cls) => {
            try {
              const res = await fetchClassSessions(cls.id);
              return res.items.map(
                (ses): PortalSessionView => ({
                  ...ses,
                  classId: cls.id,
                  className: cls.name,
                  classCode: cls.code,
                  colorHex: cls.colorHex,
                }),
              );
            } catch {
              return [] as PortalSessionView[];
            }
          }),
        );

        if (!active) return;
        const merged = sessionResults
          .flat()
          .sort((a, b) => {
            const dCmp = extractVnDateKey(a.sessionDate).localeCompare(
              extractVnDateKey(b.sessionDate),
            );
            if (dCmp !== 0) return dCmp;
            return a.startTime.localeCompare(b.startTime);
          });
        setSessions(merged);
      })
      .catch(() => {
        if (active) {
          setClasses([]);
          setSessions([]);
        }
      })
      .finally(() => {
        if (active) setLoadingSchedule(false);
      });

    return () => {
      active = false;
    };
  }, [selectedStudentId]);

  useEffect(() => {
    if (!selectedStudentId) {
      setAttendance(null);
      return;
    }
    let active = true;
    setLoadingAttendance(true);
    setAttendanceError(null);
    fetchStudentAttendanceHistory(selectedStudentId, attendancePage, 10)
      .then((res) => {
        if (active) setAttendance(res);
      })
      .catch((err) => {
        if (active) {
          setAttendanceError(
            formatApiError(err, 'Không thể tải lịch sử điểm danh của học viên.'),
          );
        }
      })
      .finally(() => {
        if (active) setLoadingAttendance(false);
      });
    return () => {
      active = false;
    };
  }, [selectedStudentId, attendancePage]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null,
    [students, selectedStudentId],
  );

  const todayKey = useMemo(() => getVnDateString(), []);

  const upcomingSessions = useMemo(() => {
    const futureOrToday = sessions.filter(
      (s) => extractVnDateKey(s.sessionDate) >= todayKey,
    );
    return futureOrToday.length > 0 ? futureOrToday : sessions.slice(-6).reverse();
  }, [sessions, todayKey]);

  const scopedInvoices = useMemo(() => {
    if (
      activeSection === 'portal-billing' &&
      isParent &&
      students.length > 1 &&
      billingAllChildren
    ) {
      return invoices;
    }
    if (!selectedStudent) return invoices;
    return invoices.filter((inv) => inv.studentId === selectedStudent.id);
  }, [
    activeSection,
    invoices,
    isParent,
    students.length,
    billingAllChildren,
    selectedStudent,
  ]);

  const invoiceTotals = useMemo(() => {
    let totalFinal = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let unpaidCount = 0;

    for (const inv of scopedInvoices) {
      if (inv.status === 'void') continue;
      const finalAmt = Number(inv.finalAmountVnd) || 0;
      const paidAmt = Number(inv.paidAmountVnd) || 0;
      const remAmt = Number(inv.remainingAmountVnd) || 0;
      totalFinal += finalAmt;
      totalPaid += paidAmt;
      totalRemaining += remAmt;
      if (remAmt > 0) unpaidCount += 1;
    }
    return { totalFinal, totalPaid, totalRemaining, unpaidCount };
  }, [scopedInvoices]);

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Đang tải thông tin học tập và học phí...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Thanh chọn con dành cho Phụ huynh có nhiều con */}
      {isParent && students.length > 1 && (
        <section
          aria-label="Chọn học viên cần theo dõi"
          className="rounded-lg border border-slate-200 bg-white p-3.5"
        >
          <p className="text-xs font-semibold text-slate-600">
            Học viên trong gia đình ({students.length} em)
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {students.map((st) => {
              const isSelected = selectedStudent?.id === st.id && !billingAllChildren;
              return (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setSelectedStudentId(st.id);
                    setBillingAllChildren(false);
                    setAttendancePage(1);
                  }}
                  className={`min-h-[42px] rounded-md border px-3.5 py-1.5 text-left text-xs font-medium transition ${
                    isSelected
                      ? 'border-[#0F2942] bg-[#0F2942] text-white'
                      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="font-semibold">{st.fullName}</span>
                  <span
                    className={`ml-1.5 font-mono text-[11px] ${
                      isSelected ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    ({st.studentCode})
                  </span>
                </button>
              );
            })}
            {activeSection === 'portal-billing' && (
              <button
                type="button"
                aria-pressed={billingAllChildren}
                onClick={() => setBillingAllChildren(true)}
                className={`min-h-[42px] rounded-md border px-3.5 py-1.5 text-xs font-medium transition ${
                  billingAllChildren
                    ? 'border-[#0F2942] bg-[#0F2942] text-white'
                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                }`}
              >
                Tất cả hóa đơn gia đình
              </button>
            )}
          </div>
        </section>
      )}

      {/* Cảnh báo nếu học viên đang bị khóa */}
      {selectedStudent?.status === 'locked' && (
        <div
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          Hồ sơ học viên <strong>{selectedStudent.fullName}</strong> hiện đang ở
          trạng thái <strong>Đang khóa</strong>. Vui lòng kiểm tra mục Học phí &amp;
          Hóa đơn và liên hệ Chủ CLB để mở lại hồ sơ.
        </div>
      )}

      {students.length === 0 && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          Tài khoản của bạn chưa được liên kết với hồ sơ học viên nào. Vui lòng
          liên hệ Chủ CLB để hoàn tất liên kết hồ sơ.
        </div>
      )}

      {/* SECTION 1: TỔNG QUAN */}
      {activeSection === 'overview' && selectedStudent && (
        <div className="space-y-4">
          {/* Thẻ hồ sơ học viên */}
          <section className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Hồ sơ học viên
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                  {selectedStudent.fullName}
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-mono font-semibold text-slate-800">
                    {selectedStudent.studentCode}
                  </span>
                  <span>· {selectedStudent.age} tuổi</span>
                  <span>
                    · Cơ sở: {selectedStudent.branch?.name || 'Đang cập nhật'}
                  </span>
                  {selectedStudent.currentBelt && (
                    <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-800">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-slate-300"
                        style={{
                          backgroundColor: selectedStudent.currentBelt.colorHex,
                        }}
                        aria-hidden="true"
                      />
                      {selectedStudent.currentBelt.name}
                    </span>
                  )}
                </div>
              </div>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {STUDENT_STATUS_LABELS[selectedStudent.status] ||
                  selectedStudent.status}
              </span>
            </div>
          </section>

          {/* 3 chỉ số tổng hợp */}
          <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <button
              type="button"
              onClick={() => onNavigateSection('portal-schedule')}
              className="p-4 text-left transition hover:bg-slate-50/80"
            >
              <p className="text-xs font-medium text-slate-500">
                Lớp đang theo học
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                {classes.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {upcomingSessions.length} buổi tập gần nhất
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('portal-schedule')}
              className="p-4 text-left transition hover:bg-slate-50/80"
            >
              <p className="text-xs font-medium text-slate-500">
                Tỷ lệ chuyên cần
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
                {loadingAttendance
                  ? '—'
                  : `${attendance?.summary.attendanceRatePercent ?? 0}%`}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                Đã chấm {attendance?.summary.totalMarked ?? 0} buổi · Có mặt{' '}
                {attendance?.summary.present ?? 0}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSection('portal-billing')}
              className="p-4 text-left transition hover:bg-slate-50/80"
            >
              <p className="text-xs font-medium text-slate-500">
                Học phí cần thanh toán
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  invoiceTotals.totalRemaining > 0
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {formatVnd(invoiceTotals.totalRemaining)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {invoiceTotals.unpaidCount} hóa đơn chưa đóng đủ
              </p>
            </button>
          </section>

          {/* 2 cột tóm tắt nhanh: Buổi học sắp tới + Hóa đơn chưa đóng */}
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Buổi tập sắp tới
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('portal-schedule')}
                  className="text-xs font-medium text-[#0F2942] hover:underline"
                >
                  Xem lịch &amp; điểm danh
                </button>
              </div>
              {upcomingSessions.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  Chưa có lịch buổi tập sắp tới.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 px-4 text-sm">
                  {upcomingSessions.slice(0, 4).map((ses) => (
                    <li
                      key={ses.id}
                      className="flex items-center justify-between gap-2 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: ses.colorHex }}
                            aria-hidden="true"
                          />
                          <p className="truncate font-medium text-slate-900">
                            {ses.className}
                          </p>
                        </div>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                          {formatSessionDateWithWeekdayVn(ses.sessionDate)} ·{' '}
                          {ses.startTime}–{ses.endTime}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-medium ${SESSION_BADGE_STYLES[ses.status]}`}
                      >
                        {formatSessionStatusVn(ses.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Hóa đơn học phí gần đây
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('portal-billing')}
                  className="text-xs font-medium text-[#0F2942] hover:underline"
                >
                  Xem tất cả hóa đơn
                </button>
              </div>
              {scopedInvoices.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">
                  Chưa có hóa đơn học phí nào.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 px-4 text-sm">
                  {scopedInvoices.slice(0, 4).map((inv) => {
                    const rem = Number(inv.remainingAmountVnd) || 0;
                    const stStyle = INVOICE_DOT_STYLES[inv.status];
                    return (
                      <li
                        key={inv.id}
                        className="flex items-center justify-between gap-2 py-3"
                      >
                        <div>
                          <p className="font-medium text-slate-900">
                            {inv.note ||
                              `${INVOICE_TYPE_LABELS[inv.invoiceType]}${inv.billingPeriod ? ` (${inv.billingPeriod})` : ''}`}
                          </p>
                          <p className="text-xs tabular-nums text-slate-500">
                            {inv.invoiceCode} · Hạn {formatDateVn(inv.dueDate)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p
                            className={`font-semibold tabular-nums ${
                              rem > 0 ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {rem > 0
                              ? `Còn ${formatVnd(rem)}`
                              : formatVnd(Number(inv.finalAmountVnd))}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${stStyle.text}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${stStyle.dot}`}
                            />
                            {INVOICE_STATUS_LABELS[inv.status]}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* SECTION 2: LỊCH TẬP & ĐIỂM DANH */}
      {activeSection === 'portal-schedule' && (
        <div className="space-y-4">
          {/* Lớp đang học & lịch tuần */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Lớp học &amp; Lịch tập trong tuần ({classes.length})
              </h2>
            </div>
            {classes.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">
                {loadingSchedule
                  ? 'Đang tải danh sách lớp học...'
                  : 'Học viên hiện chưa được xếp lớp tập.'}
              </p>
            ) : (
              <div className="grid gap-3 p-4 md:grid-cols-2">
                {classes.map((cls) => (
                  <article
                    key={cls.id}
                    className="rounded-md border border-slate-200 bg-slate-50/60 p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cls.colorHex }}
                        aria-hidden="true"
                      />
                      <h3 className="text-sm font-semibold text-slate-900">
                        {cls.name}
                      </h3>
                      <span className="font-mono text-xs text-slate-500">
                        ({cls.code})
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Cơ sở: {cls.branch.name}
                      {cls.targetGroup ? ` · ${cls.targetGroup}` : ''}
                    </p>
                    {cls.schedules.length === 0 ? (
                      <p className="mt-2 text-xs text-slate-500">
                        Chưa có lịch tập cố định.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1 text-xs text-slate-700">
                        {cls.schedules.map((sc) => (
                          <li key={sc.id} className="tabular-nums">
                            {formatDayOfWeekVn(sc.dayOfWeek)} ({sc.startTime}–
                            {sc.endTime}) · HLV:{' '}
                            {cleanPersonDisplayName(sc.instructorName)}
                            {sc.roomName ? ` · ${sc.roomName}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Các buổi tập sắp tới */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Các buổi tập sắp tới ({upcomingSessions.length})
              </h2>
            </div>
            {upcomingSessions.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">
                Chưa có lịch buổi tập nào được phát hành.
              </p>
            ) : (
              <div className="grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingSessions.slice(0, 9).map((ses) => (
                  <div
                    key={ses.id}
                    className="rounded-md border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {ses.className}
                      </span>
                      <span
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${SESSION_BADGE_STYLES[ses.status]}`}
                      >
                        {formatSessionStatusVn(ses.status)}
                      </span>
                    </div>
                    <p className="mt-1 tabular-nums text-slate-700">
                      {formatSessionDateWithWeekdayVn(ses.sessionDate)} ·{' '}
                      {ses.startTime}–{ses.endTime}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      HLV:{' '}
                      {cleanPersonDisplayName(
                        ses.substituteInstructor?.user.fullName ||
                          ses.instructor.user.fullName,
                      )}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Chuyên cần & Lịch sử điểm danh */}
          {selectedStudent && (
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Chuyên cần &amp; Lịch sử điểm danh — {selectedStudent.fullName}
                  </h2>
                  {attendance && (
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                      Tỷ lệ chuyên cần:{' '}
                      <strong className="text-slate-900">
                        {attendance.summary.attendanceRatePercent}%
                      </strong>{' '}
                      ({attendance.summary.totalMarked} buổi đã điểm danh)
                    </p>
                  )}
                </div>
              </div>

              <div className="p-4">
                {loadingAttendance ? (
                  <p className="text-sm text-slate-500">
                    Đang tải lịch sử điểm danh...
                  </p>
                ) : attendanceError ? (
                  <div
                    role="alert"
                    className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                  >
                    {attendanceError}
                  </div>
                ) : !attendance ? null : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Có mặt</p>
                        <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700">
                          {attendance.summary.present}
                        </p>
                      </div>
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Đi muộn</p>
                        <p className="mt-0.5 text-xl font-bold tabular-nums text-amber-700">
                          {attendance.summary.late}
                        </p>
                      </div>
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Vắng có phép</p>
                        <p className="mt-0.5 text-xl font-bold tabular-nums text-sky-700">
                          {attendance.summary.absentExcused}
                        </p>
                      </div>
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
                        <p className="text-xs text-slate-500">Vắng không phép</p>
                        <p className="mt-0.5 text-xl font-bold tabular-nums text-red-700">
                          {attendance.summary.absentUnexcused}
                        </p>
                      </div>
                    </div>

                    {attendance.items.length === 0 ? (
                      <p className="py-4 text-center text-sm text-slate-500">
                        Chưa có bản ghi điểm danh nào.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                          <thead className="bg-slate-50">
                            <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                              <th className="px-3 py-2">Ngày &amp; Giờ học</th>
                              <th className="px-3 py-2">Lớp tập</th>
                              <th className="px-3 py-2">Trạng thái</th>
                              <th className="px-3 py-2">Ghi chú luyện tập</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {attendance.items.map((record) => {
                              const lateTime =
                                record.status === 'late'
                                  ? formatTimeVn(record.checkedInAt)
                                  : null;
                              return (
                                <tr key={record.id} className="hover:bg-slate-50/70">
                                  <td className="px-3 py-2.5 text-xs tabular-nums text-slate-700">
                                    <div className="font-medium text-slate-900">
                                      {formatSessionDateWithWeekdayVn(
                                        record.session.sessionDate,
                                      )}
                                    </div>
                                    <div className="text-slate-500">
                                      {record.session.startTime}–
                                      {record.session.endTime}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2.5 text-xs font-medium text-slate-900">
                                    {record.session.className}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span
                                      className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${ATTENDANCE_BADGE_STYLES[record.status]}`}
                                    >
                                      {formatAttendanceStatusVn(record.status)}
                                    </span>
                                    {lateTime && (
                                      <p className="mt-1 text-[11px] font-medium tabular-nums text-amber-800">
                                        Vào sân lúc {lateTime}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-xs text-slate-600">
                                    {record.trainingNote || '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {attendance.pagination.totalPages > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
                        <span className="tabular-nums">
                          Trang {attendance.pagination.page}/
                          {attendance.pagination.totalPages} · Tổng{' '}
                          {attendance.pagination.total} buổi
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={attendancePage <= 1 || loadingAttendance}
                            onClick={() =>
                              setAttendancePage((p) => Math.max(1, p - 1))
                            }
                            className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Trang trước
                          </button>
                          <button
                            type="button"
                            disabled={
                              attendancePage >=
                                attendance.pagination.totalPages ||
                              loadingAttendance
                            }
                            onClick={() =>
                              setAttendancePage((p) =>
                                Math.min(
                                  attendance.pagination.totalPages,
                                  p + 1,
                                ),
                              )
                            }
                            className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Trang sau
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 3: HỌC PHÍ & HÓA ĐƠN */}
      {activeSection === 'portal-billing' && (
        <div className="space-y-4">
          <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Tổng học phí phải đóng
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                {formatVnd(invoiceTotals.totalFinal)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">
                Tổng đã thanh toán
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
                {formatVnd(invoiceTotals.totalPaid)}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs font-medium text-slate-500">Tổng còn nợ</p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  invoiceTotals.totalRemaining > 0
                    ? 'text-red-700'
                    : 'text-slate-900'
                }`}
              >
                {formatVnd(invoiceTotals.totalRemaining)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {invoiceTotals.unpaidCount} hóa đơn chưa đóng đủ
              </p>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Danh sách hóa đơn học phí ({scopedInvoices.length})
              </h2>
              <button
                type="button"
                onClick={() => void loadPortalBase()}
                className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Làm mới
              </button>
            </div>

            {scopedInvoices.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                Chưa có hóa đơn học phí nào.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50">
                    <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2.5">Mã HĐ</th>
                      {isParent && students.length > 1 && (
                        <th className="px-4 py-2.5">Học viên</th>
                      )}
                      <th className="px-4 py-2.5">Kỳ / Diễn giải</th>
                      <th className="px-4 py-2.5">Hạn đóng</th>
                      <th className="px-4 py-2.5 text-right">Tổng tiền</th>
                      <th className="px-4 py-2.5 text-right">Đã thu</th>
                      <th className="px-4 py-2.5 text-right">Còn nợ</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scopedInvoices.map((inv) => {
                      const rem = Number(inv.remainingAmountVnd) || 0;
                      const stStyle = INVOICE_DOT_STYLES[inv.status];
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-800">
                            {inv.invoiceCode}
                          </td>
                          {isParent && students.length > 1 && (
                            <td className="px-4 py-2.5 text-xs font-medium text-slate-900">
                              {inv.student.fullName}
                            </td>
                          )}
                          <td className="px-4 py-2.5 text-xs text-slate-700">
                            <div className="font-medium text-slate-900">
                              {inv.note || INVOICE_TYPE_LABELS[inv.invoiceType]}
                            </div>
                            {inv.billingPeriod && (
                              <div className="text-[11px] tabular-nums text-slate-500">
                                Kỳ {inv.billingPeriod}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs tabular-nums text-slate-600">
                            {formatDateVn(inv.dueDate)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">
                            {formatVnd(Number(inv.finalAmountVnd))}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                            {formatVnd(Number(inv.paidAmountVnd))}
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                              rem > 0 ? 'text-red-700' : 'text-slate-400'
                            }`}
                          >
                            {formatVnd(rem)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${stStyle.text}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${stStyle.dot}`}
                              />
                              {INVOICE_STATUS_LABELS[inv.status]}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
