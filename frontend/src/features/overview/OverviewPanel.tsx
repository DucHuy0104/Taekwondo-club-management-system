'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AuditLogItem,
  AuthUser,
  fetchAuditLogs,
} from '@/features/auth/api';
import {
  fetchMonthlyAccounting,
  MonthlyAccountingSummary,
} from '@/features/billing/api';
import { getCurrentVnMonthString } from '@/features/billing/billing-utils';
import {
  fetchClasses,
  fetchInstructors,
  InstructorItem,
  TrainingClassItem,
} from '@/features/classes/api';
import { formatDayOfWeekVn } from '@/features/classes/class-utils';
import {
  fetchStudentSummary,
  StudentSummaryResponse,
} from '@/features/students/api';
import { formatDateTimeVn, formatDateVn, formatVnd } from '@/shared/utils/format';
import {
  formatAuditActionVn,
  summarizeClasses,
} from './overview-utils';

const EMPTY_STUDENT_SUMMARY: StudentSummaryResponse = {
  total: 0,
  active: 0,
  pendingOrTrial: 0,
  onHold: 0,
  locked: 0,
  archived: 0,
  beltDistribution: [],
};

export type OverviewTargetTab =
  | 'students'
  | 'classes'
  | 'attendance'
  | 'billing'
  | 'users'
  | 'audit';

interface OverviewPanelProps {
  user: AuthUser;
  isAdmin: boolean;
  canViewClasses: boolean;
  onNavigateTab: (tab: OverviewTargetTab) => void;
}

export function OverviewPanel({
  isAdmin,
  canViewClasses,
  onNavigateTab,
}: OverviewPanelProps) {
  const currentMonth = getCurrentVnMonthString();
  const [loading, setLoading] = useState(true);
  const [studentStats, setStudentStats] = useState<StudentSummaryResponse>(
    EMPTY_STUDENT_SUMMARY,
  );
  const [classes, setClasses] = useState<TrainingClassItem[]>([]);
  const [instructors, setInstructors] = useState<InstructorItem[]>([]);
  const [accounting, setAccounting] =
    useState<MonthlyAccountingSummary | null>(null);
  const [recentLogs, setRecentLogs] = useState<AuditLogItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, classesRes, instructorsRes, accountingRes, auditRes] =
        await Promise.all([
          fetchStudentSummary().catch(() => EMPTY_STUDENT_SUMMARY),
          canViewClasses
            ? fetchClasses().catch(() => ({ items: [] as TrainingClassItem[] }))
            : Promise.resolve({ items: [] as TrainingClassItem[] }),
          canViewClasses
            ? fetchInstructors().catch(() => ({ items: [] as InstructorItem[] }))
            : Promise.resolve({ items: [] as InstructorItem[] }),
          isAdmin
            ? fetchMonthlyAccounting(currentMonth).catch(() => null)
            : Promise.resolve(null),
          isAdmin
            ? fetchAuditLogs({ page: 1, pageSize: 6 }).catch(() => ({
                items: [] as AuditLogItem[],
              }))
            : Promise.resolve({ items: [] as AuditLogItem[] }),
        ]);

      setStudentStats(summaryRes);
      setClasses(classesRes.items);
      setInstructors(instructorsRes.items);
      setAccounting(accountingRes);
      setRecentLogs(auditRes.items.slice(0, 6));
    } catch {
      setError('Không thể tải dữ liệu tổng quan.');
    } finally {
      setLoading(false);
    }
  }, [canViewClasses, currentMonth, isAdmin]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const classStats = summarizeClasses(classes);

  const unpaidInvoices = accounting
    ? accounting.invoices.filter((inv) => Number(inv.remainingAmountVnd) > 0)
    : [];

  const totalCollected = Number(
    accounting?.periodSummary.collectedForPeriodVnd ?? 0,
  );
  const totalBilled = Number(accounting?.periodSummary.totalBilledVnd ?? 0);
  const totalOutstanding = Number(
    accounting?.periodSummary.outstandingVnd ?? 0,
  );

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Flat Unified KPI Strip — No rainbow gradients */}
      <section className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateTab('students')}
          className="p-4 text-left transition hover:bg-slate-50/80"
        >
          <p className="text-xs font-medium text-slate-500">Học viên đang học</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
            {loading ? '—' : studentStats.active}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            Tổng {studentStats.total} · {studentStats.pendingOrTrial} chờ duyệt ·{' '}
            {studentStats.onHold} bảo lưu
          </p>
        </button>

        {canViewClasses && (
          <button
            type="button"
            onClick={() => onNavigateTab('classes')}
            className="p-4 text-left transition hover:bg-slate-50/80"
          >
            <p className="text-xs font-medium text-slate-500">Lớp đang mở</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
              {loading ? '—' : classStats.activeClasses}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              Tổng sĩ số {classStats.totalEnrolled} học viên · {instructors.length} HLV
            </p>
          </button>
        )}

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="p-4 text-left transition hover:bg-slate-50/80"
            >
              <p className="text-xs font-medium text-slate-500">
                Đã thu tháng {currentMonth}
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
                {loading ? '—' : formatVnd(totalCollected)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                Đạt {accounting?.periodSummary.collectionRatePercent ?? 0}% /{' '}
                {formatVnd(totalBilled)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="p-4 text-left transition hover:bg-slate-50/80"
            >
              <p className="text-xs font-medium text-slate-500">
                Công nợ tháng {currentMonth}
              </p>
              <p
                className={`mt-1.5 text-2xl font-bold tabular-nums ${
                  totalOutstanding > 0 ? 'text-red-700' : 'text-slate-900'
                }`}
              >
                {loading ? '—' : formatVnd(totalOutstanding)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-slate-500">
                {unpaidInvoices.length} hóa đơn chưa thu đủ
              </p>
            </button>
          </>
        )}
      </section>

      {/* Main Operational Split: 8 cols Tables / 4 cols Side Panels */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Column: Real Operational Tables */}
        <div className="space-y-4 lg:col-span-8">
          {/* Table 1: Unpaid Tuition This Month (Admin) */}
          {isAdmin && (
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Học phí chưa thu đủ — Tháng {currentMonth}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('billing')}
                  className="text-xs font-medium text-[#0F2942] hover:underline"
                >
                  Mở sổ thu phí
                </button>
              </div>
              {loading ? (
                <p className="p-4 text-sm text-slate-500">Đang tải...</p>
              ) : unpaidInvoices.length === 0 ? (
                <p className="px-4 py-5 text-sm text-slate-500">
                  Không có hóa đơn chưa thu trong tháng {currentMonth}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2">Học viên</th>
                        <th className="px-4 py-2">Mã hóa đơn</th>
                        <th className="px-4 py-2">Hạn đóng</th>
                        <th className="px-4 py-2 text-right">Còn nợ</th>
                        <th className="px-4 py-2 text-right" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {unpaidInvoices.slice(0, 6).map((inv) => (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {inv.student.fullName}
                            <span className="ml-1.5 text-xs font-normal text-slate-500">
                              {inv.student.studentCode}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
                            {inv.invoiceCode}
                          </td>
                          <td className="px-4 py-2.5 tabular-nums text-slate-600">
                            {formatDateVn(inv.dueDate)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-red-700">
                            {formatVnd(Number(inv.remainingAmountVnd))}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => onNavigateTab('billing')}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
                            >
                              Thu phí
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Table 2: Class Schedule & Occupancy */}
          {canViewClasses && (
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Lớp tập & Sĩ số hiện tại
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('classes')}
                  className="text-xs font-medium text-[#0F2942] hover:underline"
                >
                  Quản lý lớp
                </button>
              </div>
              {loading ? (
                <p className="p-4 text-sm text-slate-500">Đang tải...</p>
              ) : classes.length === 0 ? (
                <div className="flex items-center justify-between px-4 py-5">
                  <p className="text-sm text-slate-500">Chưa có lớp tập nào.</p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('classes')}
                      className="rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A5C]"
                    >
                      + Tạo lớp tập
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2">Lớp tập</th>
                        <th className="px-4 py-2">Lịch trong tuần</th>
                        <th className="px-4 py-2 text-right">Sĩ số</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classes.slice(0, 8).map((cls) => (
                        <tr key={cls.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: cls.colorHex }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-slate-900">
                                {cls.name}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">
                            {cls.schedules.length === 0
                              ? 'Chưa xếp lịch'
                              : cls.schedules
                                  .map(
                                    (s) =>
                                      `${formatDayOfWeekVn(s.dayOfWeek)} ${s.startTime}–${s.endTime}`,
                                  )
                                  .join(', ')}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                            {cls.maxCapacity <= 0 ? (
                              <span>{cls.activeEnrollmentCount} (Không giới hạn)</span>
                            ) : (
                              <span
                                className={
                                  cls.activeEnrollmentCount >= cls.maxCapacity
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                                }
                              >
                                {cls.activeEnrollmentCount}/{cls.maxCapacity}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Actions, Belt Breakdown, Activity */}
        <div className="space-y-4 lg:col-span-4">
          {(isAdmin || canViewClasses) && (
            <section className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Thao tác nhanh
                </h2>
                <button
                  type="button"
                  onClick={loadOverview}
                  disabled={loading}
                  className="text-xs font-medium text-slate-500 hover:text-slate-900"
                >
                  Làm mới
                </button>
              </div>
              <div className="mt-3 grid gap-2">
                {canViewClasses && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('attendance')}
                    className="min-h-[44px] w-full rounded-md bg-[#0F2942] px-3 py-2 text-left text-xs font-semibold text-white hover:bg-[#163A5C]"
                  >
                    Điểm danh buổi học hôm nay
                  </button>
                )}
                {isAdmin && (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('students')}
                      className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      + Tiếp nhận học viên mới
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('billing')}
                      className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      Thu học phí & Sổ quỹ tháng {currentMonth}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('classes')}
                      className="min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                    >
                      + Mở lớp tập mới
                    </button>
                  </>
                )}
              </div>
            </section>
          )}

          {/* Belt Distribution */}
          <section className="rounded-lg border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Cấp đai học viên
              </h2>
            </div>
            {studentStats.beltDistribution.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">Chưa có dữ liệu.</p>
            ) : (
              <ul className="divide-y divide-slate-100 px-4 py-1 text-xs">
                {studentStats.beltDistribution.slice(0, 6).map((belt) => (
                  <li
                    key={belt.name}
                    className="flex items-center justify-between py-2.5"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-700">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-slate-300"
                        style={{ backgroundColor: belt.colorHex }}
                        aria-hidden="true"
                      />
                      {belt.name}
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {belt.count} ({belt.percent}%)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Activity */}
          {isAdmin && (
            <section className="rounded-lg border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Thao tác gần đây
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('audit')}
                  className="text-xs font-medium text-[#0F2942] hover:underline"
                >
                  Tất cả
                </button>
              </div>
              {recentLogs.length === 0 ? (
                <p className="p-4 text-xs text-slate-500">Chưa có dữ liệu.</p>
              ) : (
                <ul className="divide-y divide-slate-100 px-4 py-1 text-xs">
                  {recentLogs.map((log) => (
                    <li key={log.id} className="py-2.5">
                      <p className="font-medium text-slate-800">
                        {formatAuditActionVn(log.action)}
                      </p>
                      <p className="mt-0.5 tabular-nums text-[11px] text-slate-500">
                        {log.actor?.fullName
                          ? log.actor.fullName.replace(/\s*\(Dev\)\s*$/i, '').trim()
                          : 'Hệ thống'}{' '}
                        · {formatDateTimeVn(log.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
