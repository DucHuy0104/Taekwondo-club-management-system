'use client';

import { ReactNode, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import vi from '@/shared/i18n/vi.json';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/format';
import { formatApiError } from '@/shared/api/client';
import {
  AuditLogItem,
  AuthUser,
  fetchAuditLogs,
  fetchUsers,
  getMe,
  logout,
  PaginationMeta,
  UserListItem,
} from '@/features/auth/api';
import { StudentsPanel } from '@/features/students/StudentsPanel';
import { ClassesPanel } from '@/features/classes/ClassesPanel';
import { AttendancePanel } from '@/features/attendance/AttendancePanel';
import { BillingPanel } from '@/features/billing/BillingPanel';
import { OverviewPanel } from '@/features/overview/OverviewPanel';
import { formatAuditActionVn } from '@/features/overview/overview-utils';

type TabKey =
  | 'overview'
  | 'students'
  | 'classes'
  | 'attendance'
  | 'billing'
  | 'users'
  | 'audit';

const VALID_TABS: readonly TabKey[] = [
  'overview',
  'students',
  'classes',
  'attendance',
  'billing',
  'users',
  'audit',
];

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Chủ CLB',
  INSTRUCTOR: 'Huấn luyện viên',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học viên',
};

const USER_STATUS_LABELS: Record<string, string> = {
  active: 'Đang hoạt động',
  locked: 'Đang khóa',
  inactive: 'Ngừng hoạt động',
};

const TAB_TITLES: Record<TabKey, string> = {
  overview: 'Tổng quan',
  students: 'Danh sách học viên',
  classes: 'Lớp tập & Lịch học',
  attendance: 'Điểm danh buổi học',
  billing: 'Thu học phí & Sổ quỹ',
  users: 'Tài khoản hệ thống',
  audit: 'Nhật ký thao tác',
};

interface NavItemConfig {
  key: TabKey;
  label: string;
  icon: ReactNode;
  visible: boolean;
}

function cleanDisplayName(fullName: string): string {
  return fullName.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPagination, setUsersPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [auditPagination, setAuditPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [tabLoading, setTabLoading] = useState(false);

  const isAdmin = user?.roles.includes('ADMIN') ?? false;
  const canManageClub = isAdmin;
  const canViewClasses =
    (user?.roles.includes('ADMIN') || user?.roles.includes('INSTRUCTOR')) ??
    false;

  const rawTab = searchParams.get('tab');
  const requestedTab: TabKey = VALID_TABS.includes(rawTab as TabKey)
    ? (rawTab as TabKey)
    : 'overview';

  const activeTab: TabKey = useMemo(() => {
    if (!user) return 'overview';
    if (
      (requestedTab === 'billing' ||
        requestedTab === 'users' ||
        requestedTab === 'audit') &&
      !isAdmin
    ) {
      return 'overview';
    }
    if (
      (requestedTab === 'classes' || requestedTab === 'attendance') &&
      !canViewClasses
    ) {
      return 'overview';
    }
    return requestedTab;
  }, [user, requestedTab, isAdmin, canViewClasses]);

  const navigateTab = useCallback(
    (tab: TabKey) => {
      setError(null);
      setMobileMenuOpen(false);
      router.replace(`/dashboard?tab=${tab}`, { scroll: false });
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    getMe()
      .then((res) => {
        if (active) {
          setUser(res.user);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          router.replace('/login');
        }
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    if (activeTab === 'users') {
      setTabLoading(true);
      setError(null);
      fetchUsers(usersPage, 20)
        .then((res) => {
          setUsers(res.items);
          if (res.pagination) setUsersPagination(res.pagination);
        })
        .catch((err) => setError(formatApiError(err, vi.auth.forbidden)))
        .finally(() => setTabLoading(false));
    } else if (activeTab === 'audit') {
      setTabLoading(true);
      setError(null);
      fetchAuditLogs({
        page: auditPage,
        pageSize: 20,
        entityType: auditEntityFilter || undefined,
      })
        .then((res) => {
          setAuditLogs(res.items);
          if (res.pagination) setAuditPagination(res.pagination);
        })
        .catch((err) => setError(formatApiError(err, vi.auth.forbidden)))
        .finally(() => setTabLoading(false));
    }
  }, [activeTab, isAdmin, user, usersPage, auditPage, auditEntityFilter]);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      router.replace('/login');
    }
  }

  const navGroups = useMemo(
    (): Array<{ heading: string; items: NavItemConfig[] }> => [
      {
        heading: 'Quản lý',
        items: [
          {
            key: 'overview',
            label: vi.dashboard.tabOverview,
            visible: true,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 13h8V3H3v10zm10 8h8V11h-8v10zM3 21h8v-6H3v6zm10-12h8V3h-8v6z" />
              </svg>
            ),
          },
          {
            key: 'students',
            label: vi.dashboard.tabStudents,
            visible: true,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H2v-2a4 4 0 014-4h7a4 4 0 014 4v2zm-5-10a4 4 0 100-8 4 4 0 000 8z" />
              </svg>
            ),
          },
          {
            key: 'classes',
            label: vi.dashboard.tabClasses,
            visible: canViewClasses,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            ),
          },
          {
            key: 'attendance',
            label: vi.dashboard.tabAttendance,
            visible: canViewClasses,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            ),
          },
        ],
      },
      {
        heading: 'Tài chính',
        items: [
          {
            key: 'billing',
            label: vi.dashboard.tabBilling,
            visible: isAdmin,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            ),
          },
        ],
      },
      {
        heading: 'Hệ thống',
        items: [
          {
            key: 'users',
            label: vi.dashboard.tabUsers,
            visible: isAdmin,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 13v-1a4 4 0 00-3-3.87M9 11a4 4 0 00-4 4v5h12v-5a4 4 0 00-4-4H9z" />
              </svg>
            ),
          },
          {
            key: 'audit',
            label: vi.dashboard.tabAudit,
            visible: isAdmin,
            icon: (
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            ),
          },
        ],
      },
    ],
    [canViewClasses, isAdmin],
  );

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F4F6F8] px-4">
        <p className="text-sm text-slate-600">{vi.dashboard.loading}</p>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  const displayName = cleanDisplayName(user.fullName);
  const roleDisplay =
    user.roles.map((r) => ROLE_LABELS[r] || r).join(', ') || '—';
  const todayLabel = formatDateVn(new Date());

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
        <div className="flex items-center gap-2.5">
          <svg
            className="h-7 w-7 shrink-0 text-[#0F2942]"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <rect width="32" height="32" rx="6" fill="currentColor" />
            <path d="M7 14h18v3.5H7V14z" fill="#FFFFFF" />
            <path d="M13 17.5l-3.5 7.5h3.2l2.3-5.2 2.3 5.2h3.2L17 17.5h-4z" fill="#DC2626" />
            <path d="M12.5 11.5h7V14h-7v-2.5z" fill="#FFFFFF" />
          </svg>
          <span className="text-sm font-bold tracking-tight text-[#0F2942]">
            CLB Taekwondo
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng menu"
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
        >
          ✕
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Điều hướng chính" className="flex-1 space-y-5 overflow-y-auto py-4">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((i) => i.visible);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.heading}>
              <p className="px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.heading}
              </p>
              <div className="mt-1.5 space-y-0.5">
                {visibleItems.map((item) => {
                  const isActive = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => navigateTab(item.key)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex min-h-[40px] w-full items-center gap-2.5 border-l-[3px] px-4 py-2 text-left text-sm transition ${
                        isActive
                          ? 'border-[#0F2942] bg-[#EEF4F9] font-semibold text-[#0F2942]'
                          : 'border-transparent font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className={isActive ? 'text-[#0F2942]' : 'text-slate-400'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Subtle Footer */}
      <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
        <p className="truncate font-medium text-slate-800">{displayName}</p>
        <p className="truncate text-[11px] text-slate-500">{user.email || user.phone || roleDisplay}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F8] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-[232px]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[82vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-[232px]">
        {/* Flat Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="truncate text-base font-semibold text-slate-900">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-3 text-xs">
            <span className="hidden tabular-nums text-slate-500 sm:inline">
              {todayLabel}
            </span>
            <span className="hidden h-4 w-px bg-slate-200 sm:inline" />
            <span className="hidden font-medium text-slate-700 md:inline">
              {displayName} ({roleDisplay})
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {vi.auth.logout}
            </button>
          </div>
        </header>

        {/* Main Workspace — Flat panels directly on #F4F6F8 canvas */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewPanel
              user={user}
              isAdmin={isAdmin}
              canViewClasses={canViewClasses}
              onNavigateTab={(tab) => navigateTab(tab)}
            />
          )}

          {activeTab === 'students' && (
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <StudentsPanel canManage={canManageClub} />
            </div>
          )}

          {activeTab === 'classes' && (
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <ClassesPanel canManage={canManageClub} />
            </div>
          )}

          {activeTab === 'attendance' && canViewClasses && (
            <AttendancePanel
              canManage={canManageClub}
              onNavigateClasses={() => navigateTab('classes')}
            />
          )}

          {activeTab === 'billing' && isAdmin && <BillingPanel />}

          {activeTab === 'users' && isAdmin && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Danh sách tài khoản ({usersPagination.total || users.length})
                </h2>
              </div>
              {tabLoading ? (
                <p className="p-4 text-sm text-slate-500">{vi.dashboard.loading}</p>
              ) : users.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">{vi.dashboard.emptyUsers}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2.5">Họ tên</th>
                        <th className="px-4 py-2.5">Email / SĐT</th>
                        <th className="px-4 py-2.5">Vai trò</th>
                        <th className="px-4 py-2.5">Trạng thái</th>
                        <th className="px-4 py-2.5 text-right">Ngày tạo</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {cleanDisplayName(u.fullName)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {u.email || u.phone || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {u.roles
                              .map((r) => ROLE_LABELS[r.code] || r.name)
                              .join(', ')}
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                                u.status === 'active'
                                  ? 'text-emerald-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  u.status === 'active'
                                    ? 'bg-emerald-600'
                                    : 'bg-slate-400'
                                }`}
                              />
                              {USER_STATUS_LABELS[u.status] || u.status}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                            {formatDateVn(u.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {usersPagination.totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                      <span className="tabular-nums">
                        Trang {usersPagination.page}/{usersPagination.totalPages} · Tổng{' '}
                        {usersPagination.total} tài khoản
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={usersPage <= 1 || tabLoading}
                          onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang trước
                        </button>
                        <button
                          type="button"
                          disabled={usersPage >= usersPagination.totalPages || tabLoading}
                          onClick={() =>
                            setUsersPage((p) => Math.min(usersPagination.totalPages, p + 1))
                          }
                          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'audit' && isAdmin && (
            <div className="rounded-lg border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <h2 className="text-sm font-semibold text-slate-900">
                  Nhật ký thao tác ({auditPagination.total || auditLogs.length})
                </h2>
                <select
                  aria-label="Lọc theo đối tượng nhật ký"
                  value={auditEntityFilter}
                  onChange={(e) => {
                    setAuditEntityFilter(e.target.value);
                    setAuditPage(1);
                  }}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-700"
                >
                  <option value="">Tất cả đối tượng</option>
                  <option value="user">Tài khoản &amp; Đăng nhập</option>
                  <option value="student">Hồ sơ học viên</option>
                  <option value="class">Lớp học</option>
                  <option value="class_session">Buổi học &amp; Điểm danh</option>
                  <option value="enrollment">Ghi danh</option>
                  <option value="invoice">Hóa đơn</option>
                  <option value="payment">Thanh toán</option>
                </select>
              </div>
              {tabLoading ? (
                <p className="p-4 text-sm text-slate-500">{vi.dashboard.loading}</p>
              ) : auditLogs.length === 0 ? (
                <p className="p-4 text-sm text-slate-500">{vi.dashboard.emptyAudit}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50">
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-4 py-2.5">Thao tác</th>
                        <th className="px-4 py-2.5">Người thực hiện</th>
                        <th className="px-4 py-2.5">Vai trò</th>
                        <th className="px-4 py-2.5 text-right">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {auditLogs.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {formatAuditActionVn(item.action)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            {item.actor?.fullName
                              ? cleanDisplayName(item.actor.fullName)
                              : 'Hệ thống'}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {item.actorRole
                              ? ROLE_LABELS[item.actorRole] || item.actorRole
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">
                            {formatDateTimeVn(item.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {auditPagination.totalPages > 1 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                      <span className="tabular-nums">
                        Trang {auditPagination.page}/{auditPagination.totalPages} · Tổng{' '}
                        {auditPagination.total} bản ghi
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={auditPage <= 1 || tabLoading}
                          onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang trước
                        </button>
                        <button
                          type="button"
                          disabled={auditPage >= auditPagination.totalPages || tabLoading}
                          onClick={() =>
                            setAuditPage((p) => Math.min(auditPagination.totalPages, p + 1))
                          }
                          className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#F4F6F8] px-4">
          <p className="text-sm text-slate-600">{vi.dashboard.loading}</p>
        </main>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
