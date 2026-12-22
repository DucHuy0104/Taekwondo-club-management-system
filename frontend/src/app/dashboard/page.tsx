'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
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
  UserListItem,
} from '@/features/auth/api';
import { StudentsPanel } from '@/features/students/StudentsPanel';
import { ClassesPanel } from '@/features/classes/ClassesPanel';

type TabKey = 'overview' | 'students' | 'classes' | 'users' | 'audit';

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  INSTRUCTOR: 'Huấn luyện viên',
  RECEPTIONIST: 'Lễ tân / Học vụ',
  ACCOUNTANT: 'Kế toán',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học sinh',
  EXAMINER: 'Ban giám khảo',
};

const USER_STATUS_LABELS: Record<string, string> = {
  active: 'Đang hoạt động',
  locked: 'Đang khóa',
  inactive: 'Ngừng hoạt động',
};

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [tabLoading, setTabLoading] = useState(false);

  const isAdmin = user?.roles.includes('ADMIN') ?? false;
  const canManageStudents =
    (user?.roles.includes('ADMIN') || user?.roles.includes('RECEPTIONIST')) ??
    false;
  const canViewClasses =
    (user?.roles.includes('ADMIN') ||
      user?.roles.includes('RECEPTIONIST') ||
      user?.roles.includes('INSTRUCTOR') ||
      user?.roles.includes('ACCOUNTANT')) ??
    false;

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
      fetchUsers()
        .then((res) => setUsers(res.items))
        .catch((err) => setError(formatApiError(err, vi.auth.forbidden)))
        .finally(() => setTabLoading(false));
    } else if (activeTab === 'audit') {
      setTabLoading(true);
      setError(null);
      fetchAuditLogs()
        .then((res) => setAuditLogs(res.items))
        .catch((err) => setError(formatApiError(err, vi.auth.forbidden)))
        .finally(() => setTabLoading(false));
    }
  }, [activeTab, isAdmin, user]);

  async function handleLogout() {
    try {
      await logout();
    } finally {
      router.replace('/login');
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-4">
        <p className="text-sm text-slate-600">{vi.dashboard.loading}</p>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
            {vi.app.title}
          </p>
          <h1 className="mt-1 text-xl font-bold text-slate-900">
            {vi.dashboard.welcome}, {user.fullName}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {vi.dashboard.rolesLabel}:{' '}
            <span className="font-semibold text-slate-800">
              {user.roles.map((r) => ROLE_LABELS[r] || r).join(', ') || '—'}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {vi.auth.logout}
        </button>
      </header>

      <nav className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium ${
            activeTab === 'overview'
              ? 'bg-blue-700 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {vi.dashboard.tabOverview}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium ${
            activeTab === 'students'
              ? 'bg-blue-700 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {vi.dashboard.tabStudents}
        </button>
        {canViewClasses && (
          <button
            type="button"
            onClick={() => setActiveTab('classes')}
            className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium ${
              activeTab === 'classes'
                ? 'bg-blue-700 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {vi.dashboard.tabClasses}
          </button>
        )}
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === 'users'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {vi.dashboard.tabUsers}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium ${
                activeTab === 'audit'
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {vi.dashboard.tabAudit}
            </button>
          </>
        )}
      </nav>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {activeTab === 'overview' && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Email</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {user.email || '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">Số điện thoại</p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {user.phone || '—'}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                Số chi nhánh phân quyền
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {user.branchIds.length}
              </p>
            </div>
          </div>
        )}

        {activeTab === 'students' && (
          <StudentsPanel canManage={canManageStudents} />
        )}

        {activeTab === 'classes' && (
          <ClassesPanel canManage={canManageStudents} />
        )}

        {activeTab === 'users' && (
          <div>
            {tabLoading ? (
              <p className="text-sm text-slate-600">{vi.dashboard.loading}</p>
            ) : users.length === 0 ? (
              <p className="text-sm text-slate-600">{vi.dashboard.emptyUsers}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Họ tên</th>
                      <th className="py-2 pr-4">Email / SĐT</th>
                      <th className="py-2 pr-4">Vai trò</th>
                      <th className="py-2 pr-4">Trạng thái</th>
                      <th className="py-2">Ngày tạo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          {u.fullName}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {u.email || u.phone || '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">
                          {u.roles.map((r) => ROLE_LABELS[r.code] || r.name).join(', ')}
                        </td>
                        <td className="py-2.5 pr-4">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {USER_STATUS_LABELS[u.status] || u.status}
                          </span>
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {formatDateVn(u.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div>
            {tabLoading ? (
              <p className="text-sm text-slate-600">{vi.dashboard.loading}</p>
            ) : auditLogs.length === 0 ? (
              <p className="text-sm text-slate-600">{vi.dashboard.emptyAudit}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-500">
                      <th className="py-2 pr-4">Hành động</th>
                      <th className="py-2 pr-4">Đối tượng</th>
                      <th className="py-2 pr-4">Người thực hiện</th>
                      <th className="py-2 pr-4">Vai trò</th>
                      <th className="py-2">Thời gian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditLogs.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-blue-800">
                          {item.action}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">
                          {item.entityType}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-700">
                          {item.actor?.fullName || 'Hệ thống'}
                        </td>
                        <td className="py-2.5 pr-4 text-slate-600">
                          {item.actorRole ? ROLE_LABELS[item.actorRole] || item.actorRole : '—'}
                        </td>
                        <td className="py-2.5 text-slate-600">
                          {formatDateTimeVn(item.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
