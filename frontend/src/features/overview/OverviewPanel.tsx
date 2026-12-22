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
import { fetchStudents, StudentItem } from '@/features/students/api';
import { formatDateTimeVn, formatVnd } from '@/shared/utils/format';
import {
  formatAuditActionVn,
  summarizeClasses,
  summarizeStudents,
} from './overview-utils';

export type OverviewTargetTab =
  | 'students'
  | 'classes'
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
  user,
  isAdmin,
  canViewClasses,
  onNavigateTab,
}: OverviewPanelProps) {
  const currentMonth = getCurrentVnMonthString();
  const [loading, setLoading] = useState(true);
  const [students, setStudents] = useState<StudentItem[]>([]);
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
      const [studentsRes, classesRes, instructorsRes, accountingRes, auditRes] =
        await Promise.all([
          fetchStudents().catch(() => ({ items: [] as StudentItem[] })),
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
            ? fetchAuditLogs().catch(() => ({ items: [] as AuditLogItem[] }))
            : Promise.resolve({ items: [] as AuditLogItem[] }),
        ]);

      setStudents(studentsRes.items);
      setClasses(classesRes.items);
      setInstructors(instructorsRes.items);
      setAccounting(accountingRes);
      setRecentLogs(auditRes.items.slice(0, 5));
    } catch {
      setError('Không thể tải số liệu báo cáo tổng quan.');
    } finally {
      setLoading(false);
    }
  }, [canViewClasses, currentMonth, isAdmin]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const studentStats = summarizeStudents(students);
  const classStats = summarizeClasses(classes);

  const unpaidInvoiceCount = accounting
    ? accounting.periodSummary.invoiceCounts.unpaid +
      accounting.periodSummary.invoiceCounts.partial +
      accounting.periodSummary.invoiceCounts.overdue
    : 0;

  return (
    <div className="space-y-6">
      {/* Header bar & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Báo cáo nhanh Câu lạc bộ — Tháng {currentMonth}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Tổng hợp trực tiếp tình hình võ sinh, lớp học, doanh thu & công nợ
            hiện tại của CLB.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => onNavigateTab('students')}
                className="min-h-[38px] rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                + Tiếp nhận võ sinh
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('classes')}
                className="min-h-[38px] rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              >
                + Mở lớp học
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('billing')}
                className="min-h-[38px] rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
              >
                Kế toán tháng {currentMonth}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {loading ? 'Đang làm mới...' : 'Làm mới'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateTab('students')}
          className="group rounded-xl border border-slate-200 bg-gradient-to-br from-white to-blue-50/50 p-4 text-left transition hover:border-blue-300 hover:shadow-sm"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
              Võ sinh đang học
            </p>
            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
              Tổng {studentStats.total}
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '...' : studentStats.active}
          </p>
          <p className="mt-1.5 text-xs text-slate-600">
            {studentStats.pendingOrTrial} chờ duyệt/tập thử ·{' '}
            {studentStats.onHold} bảo lưu
          </p>
        </button>

        {canViewClasses && (
          <button
            type="button"
            onClick={() => onNavigateTab('classes')}
            className="group rounded-xl border border-slate-200 bg-gradient-to-br from-white to-indigo-50/50 p-4 text-left transition hover:border-indigo-300 hover:shadow-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">
                Lớp học & Sĩ số
              </p>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800">
                {instructors.length} HLV
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {loading ? '...' : `${classStats.activeClasses} lớp`}
            </p>
            <p className="mt-1.5 text-xs text-slate-600">
              Lấp đầy {classStats.totalEnrolled}/{classStats.totalCapacity} (
              {classStats.occupancyPercent}%) · {classStats.totalWaitlisted} chờ
            </p>
          </button>
        )}

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="group rounded-xl border border-emerald-200 bg-gradient-to-br from-white to-emerald-50/70 p-4 text-left transition hover:border-emerald-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                  Thực thu tháng {currentMonth}
                </p>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                  {accounting?.periodSummary.collectionRatePercent ?? 0}%
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-950">
                {loading
                  ? '...'
                  : formatVnd(
                      Number(
                        accounting?.periodSummary.collectedForPeriodVnd ?? 0,
                      ),
                    )}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all"
                  style={{
                    width: `${Math.min(100, accounting?.periodSummary.collectionRatePercent ?? 0)}%`,
                  }}
                />
              </div>
              <p className="mt-1 text-[11px] text-emerald-800">
                Phải thu:{' '}
                {formatVnd(
                  Number(accounting?.periodSummary.totalBilledVnd ?? 0),
                )}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="group rounded-xl border border-amber-200 bg-gradient-to-br from-white to-amber-50/70 p-4 text-left transition hover:border-amber-300 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                  Công nợ tháng {currentMonth}
                </p>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  {unpaidInvoiceCount} HĐ
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-amber-950">
                {loading
                  ? '...'
                  : formatVnd(
                      Number(accounting?.periodSummary.outstandingVnd ?? 0),
                    )}
              </p>
              <p className="mt-1.5 text-xs text-amber-900">
                Dòng tiền TM:{' '}
                {formatVnd(
                  Number(accounting?.cashFlowSummary.byMethod.cashVnd ?? 0),
                )}{' '}
                · CK:{' '}
                {formatVnd(
                  Number(
                    accounting?.cashFlowSummary.byMethod.bankTransferVnd ?? 0,
                  ),
                )}
              </p>
            </button>
          </>
        )}
      </div>

      {/* Middle Insights Grid: Class Occupancy + Belt Distribution & Action Items */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Class Capacity Overview */}
        {canViewClasses && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Tình hình sĩ số các lớp học
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('classes')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Xem tất cả →
              </button>
            </div>

            {classes.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center">
                <p className="text-sm text-slate-600">
                  Chưa có lớp học nào được tạo.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('classes')}
                    className="mt-2 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Tạo lớp học đầu tiên
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {classes.slice(0, 5).map((cls) => {
                  const pct =
                    cls.maxCapacity > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (cls.activeEnrollmentCount / cls.maxCapacity) * 100,
                          ),
                        )
                      : 0;
                  const barColor =
                    pct >= 100
                      ? 'bg-red-500'
                      : pct >= 85
                        ? 'bg-amber-500'
                        : 'bg-blue-600';

                  return (
                    <div
                      key={cls.id}
                      className="rounded-lg border border-slate-200 bg-white p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                            style={{ backgroundColor: cls.colorHex }}
                            aria-hidden="true"
                          />
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {cls.name}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-800">
                            {cls.activeEnrollmentCount}/{cls.maxCapacity}
                          </span>
                          {cls.waitingListCount > 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              +{cls.waitingListCount} chờ
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Right: Belt Distribution + Quick Alerts */}
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Phân bố cấp đai võ sinh
              </h3>
              <button
                type="button"
                onClick={() => onNavigateTab('students')}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Quản lý hồ sơ →
              </button>
            </div>

            {studentStats.beltDistribution.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">
                Chưa có dữ liệu võ sinh để thống kê cấp đai.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {studentStats.beltDistribution.slice(0, 6).map((belt) => (
                  <div key={belt.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                        <span
                          className="h-3 w-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: belt.colorHex }}
                          aria-hidden="true"
                        />
                        {belt.name}
                      </span>
                      <span className="font-semibold text-slate-700">
                        {belt.count} võ sinh ({belt.percent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-slate-700"
                        style={{ width: `${Math.max(4, belt.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actionable Reminders for Admin */}
          {isAdmin && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900">
                Việc cần chú ý hôm nay
              </h3>
              <ul className="mt-2.5 divide-y divide-slate-100 text-sm">
                <li className="flex items-center justify-between py-2">
                  <span className="text-slate-700">
                    Hồ sơ chờ duyệt / tập thử
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('students')}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      studentStats.pendingOrTrial > 0
                        ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {studentStats.pendingOrTrial} hồ sơ
                  </button>
                </li>
                <li className="flex items-center justify-between py-2">
                  <span className="text-slate-700">
                    Hóa đơn chưa thu đủ tháng {currentMonth}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('billing')}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      unpaidInvoiceCount > 0
                        ? 'bg-red-100 text-red-700 hover:bg-red-200'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {unpaidInvoiceCount} hóa đơn
                  </button>
                </li>
                <li className="flex items-center justify-between py-2">
                  <span className="text-slate-700">
                    Võ sinh trong danh sách chờ lớp
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('classes')}
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      classStats.totalWaitlisted > 0
                        ? 'bg-blue-100 text-blue-800 hover:bg-blue-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {classStats.totalWaitlisted} võ sinh
                  </button>
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Recent Club Activity + Compact Account Strip */}
      {isAdmin && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Hoạt động gần đây của CLB
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('audit')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Xem nhật ký đầy đủ →
            </button>
          </div>
          {recentLogs.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Chưa có hoạt động nào được ghi nhận.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-xs">
              {recentLogs.map((log) => (
                <li
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                      {formatAuditActionVn(log.action)}
                    </span>
                    <span className="text-slate-600">
                      bởi{' '}
                      <strong className="font-medium text-slate-800">
                        {log.actor?.fullName || 'Hệ thống'}
                      </strong>
                    </span>
                  </div>
                  <span className="text-slate-500">
                    {formatDateTimeVn(log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Compact Current Account Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
        <span>
          Tài khoản đăng nhập:{' '}
          <strong className="text-slate-900">{user.email || '—'}</strong>
        </span>
        <span>
          SĐT: <strong className="text-slate-900">{user.phone || '—'}</strong>
        </span>
        <span>
          Chi nhánh phụ trách:{' '}
          <strong className="text-slate-900">
            {user.branchIds.length > 0 ? user.branchIds.length : 'Toàn CLB'}
          </strong>
        </span>
      </div>
    </div>
  );
}
