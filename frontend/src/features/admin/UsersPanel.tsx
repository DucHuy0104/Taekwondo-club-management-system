'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateVn } from '@/shared/utils/format';
import {
  createUser,
  fetchUsers,
  PaginationMeta,
  RoleCode,
  updateUser,
  UserListItem,
  UserStatus,
} from '@/features/auth/api';
import { BranchOption, fetchStudentCatalog } from '@/features/students/api';

const ROLE_LABELS: Record<RoleCode, string> = {
  ADMIN: 'Chủ CLB',
  INSTRUCTOR: 'Huấn luyện viên',
  PARENT: 'Phụ huynh',
  STUDENT: 'Học viên',
};

const ALL_ROLES: readonly RoleCode[] = [
  'ADMIN',
  'INSTRUCTOR',
  'PARENT',
  'STUDENT',
];

const USER_STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Đang hoạt động',
  locked: 'Đang khóa',
  inactive: 'Ngừng hoạt động',
};

function cleanDisplayName(fullName: string): string {
  return fullName.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

interface UsersPanelProps {
  currentUserId?: string;
}

export function UsersPanel({ currentUserId }: UsersPanelProps) {
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRoles, setNewRoles] = useState<RoleCode[]>(['INSTRUCTOR']);
  const [newBranchId, setNewBranchId] = useState('');

  // Edit row state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRoles, setEditRoles] = useState<RoleCode[]>(['INSTRUCTOR']);
  const [editStatus, setEditStatus] = useState<UserStatus>('active');
  const [editBranchId, setEditBranchId] = useState('');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchStudentCatalog()
      .then((res) => {
        if (active) {
          setBranches(res.branches);
        }
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUsers(page, 20);
      setUsers(res.items);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải danh sách tài khoản.'));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  function toggleNewRole(role: RoleCode) {
    setNewRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  }

  async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    setError(null);

    const trimmedName = newFullName.trim();
    const trimmedEmail = newEmail.trim();
    const trimmedPhone = newPhone.trim();

    if (!trimmedName) {
      setError('Vui lòng nhập họ và tên tài khoản.');
      return;
    }
    if (!trimmedEmail && !trimmedPhone) {
      setError('Vui lòng nhập ít nhất Email hoặc Số điện thoại đăng nhập.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.');
      return;
    }
    if (newRoles.length === 0) {
      setError('Vui lòng chọn ít nhất một vai trò cho tài khoản.');
      return;
    }

    setCreating(true);
    try {
      await createUser({
        fullName: trimmedName,
        email: trimmedEmail || undefined,
        phone: trimmedPhone || undefined,
        password: newPassword,
        roles: newRoles,
        branchId: newBranchId || undefined,
      });
      setToast({
        type: 'success',
        message: `Đã tạo tài khoản "${trimmedName}" thành công.`,
      });
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setNewRoles(['INSTRUCTOR']);
      setNewBranchId('');
      setShowCreateForm(false);
      await loadUsers();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo tài khoản mới.'));
    } finally {
      setCreating(false);
    }
  }

  function toggleEditRole(role: RoleCode) {
    setEditRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  }

  function startEdit(u: UserListItem) {
    setEditingUserId(u.id);
    setEditFullName(cleanDisplayName(u.fullName));
    setEditRoles(
      u.roles.length > 0 ? u.roles.map((r) => r.code) : ['INSTRUCTOR'],
    );
    setEditStatus(u.status);
    const resolvedBranchId =
      u.roles[0]?.branch?.id ??
      u.roles[0]?.branchId ??
      u.roles.find((r) => r.branch?.id || r.branchId)?.branch?.id ??
      u.roles.find((r) => r.branchId)?.branchId ??
      '';
    setEditBranchId(resolvedBranchId);
    setError(null);
  }

  async function handleSaveEdit(userId: string) {
    if (busyUserId) return;
    if (!editFullName.trim()) {
      setError('Họ tên tài khoản không được để trống.');
      return;
    }
    if (editRoles.length === 0) {
      setError('Tài khoản phải có ít nhất một vai trò.');
      return;
    }
    setBusyUserId(userId);
    setError(null);
    try {
      await updateUser(userId, {
        fullName: editFullName.trim(),
        roles: editRoles,
        status: editStatus,
        branchId: editBranchId || null,
      });
      setToast({
        type: 'success',
        message: 'Đã cập nhật thông tin tài khoản.',
      });
      setEditingUserId(null);
      await loadUsers();
    } catch (err) {
      const msg = formatApiError(err, 'Không thể cập nhật tài khoản.');
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleLock(u: UserListItem) {
    if (busyUserId) return;
    const nextStatus: UserStatus = u.status === 'active' ? 'locked' : 'active';
    setBusyUserId(u.id);
    setError(null);
    try {
      await updateUser(u.id, { status: nextStatus });
      setToast({
        type: 'success',
        message:
          nextStatus === 'locked'
            ? `Đã khóa tài khoản "${cleanDisplayName(u.fullName)}".`
            : `Đã mở khóa tài khoản "${cleanDisplayName(u.fullName)}".`,
      });
      await loadUsers();
    } catch (err) {
      const msg = formatApiError(
        err,
        'Không thể cập nhật trạng thái khóa của tài khoản.',
      );
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast?.message ?? null}
        type={toast?.type ?? 'success'}
        onDismiss={() => setToast(null)}
      />

      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Danh sách tài khoản ({pagination.total || users.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="min-h-[38px] rounded-md bg-[#0F2942] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C]"
          >
            {showCreateForm ? 'Đóng biểu mẫu' : '+ Tạo tài khoản'}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {showCreateForm && (
          <form
            onSubmit={handleCreateUser}
            className="border-b border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="new-user-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Họ và tên *
                </label>
                <input
                  id="new-user-name"
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="VD: Nguyễn Minh Tuấn"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="new-user-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email đăng nhập
                </label>
                <input
                  id="new-user-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@taekwondo.local"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="new-user-phone"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Số điện thoại
                </label>
                <input
                  id="new-user-phone"
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="0901234567"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="new-user-password"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Mật khẩu (tối thiểu 8 ký tự) *
                </label>
                <input
                  id="new-user-password"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="new-user-branch"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Cơ sở phụ trách (tùy chọn)
                </label>
                <select
                  id="new-user-branch"
                  value={newBranchId}
                  onChange={(e) => setNewBranchId(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Toàn CLB / Chưa gắn cơ sở</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Vai trò *
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {ALL_ROLES.map((role) => {
                    const checked = newRoles.includes(role);
                    return (
                      <label
                        key={role}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                          checked
                            ? 'border-[#0F2942] bg-[#EEF4F9] text-[#0F2942]'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleNewRole(role)}
                          className="h-3.5 w-3.5 rounded border-slate-300"
                        />
                        {ROLE_LABELS[role]}
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creating}
                className="min-h-[38px] rounded-md bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
              >
                {creating ? 'Đang tạo...' : 'Lưu tài khoản'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="p-4 text-sm text-slate-500">Đang tải...</p>
        ) : users.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">Chưa có tài khoản nào.</p>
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
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isEditing = editingUserId === u.id;
                  const isBusy = busyUserId === u.id;
                  const isSelf = Boolean(currentUserId && currentUserId === u.id);

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {isEditing ? (
                          <input
                            aria-label="Sửa họ tên tài khoản"
                            value={editFullName}
                            onChange={(e) => setEditFullName(e.target.value)}
                            className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-sm"
                          />
                        ) : (
                          <span>
                            {cleanDisplayName(u.fullName)}
                            {isSelf && (
                              <span className="ml-1.5 rounded bg-[#EEF4F9] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F2942]">
                                Bạn
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        <div>{u.email || '—'}</div>
                        {u.phone && (
                          <div className="text-xs tabular-nums text-slate-500">
                            {u.phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">
                        {isEditing ? (
                          <div className="flex flex-col gap-1.5">
                            <div
                              role="group"
                              aria-label="Sửa vai trò tài khoản"
                              className="flex flex-wrap gap-1.5"
                            >
                              {ALL_ROLES.map((r) => {
                                const checked = editRoles.includes(r);
                                return (
                                  <label
                                    key={r}
                                    className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                                      checked
                                        ? 'border-[#0F2942] bg-[#EEF4F9] text-[#0F2942]'
                                        : 'border-slate-300 bg-white text-slate-700'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleEditRole(r)}
                                      className="h-3 w-3 rounded border-slate-300"
                                    />
                                    {ROLE_LABELS[r]}
                                  </label>
                                );
                              })}
                            </div>
                            <select
                              aria-label="Sửa cơ sở"
                              value={editBranchId}
                              onChange={(e) => setEditBranchId(e.target.value)}
                              className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                            >
                              <option value="">Toàn CLB</option>
                              {branches.map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.code} — {b.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          u.roles
                            .map((r) => ROLE_LABELS[r.code] || r.name)
                            .join(', ')
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <select
                            aria-label="Sửa trạng thái tài khoản"
                            value={editStatus}
                            onChange={(e) =>
                              setEditStatus(e.target.value as UserStatus)
                            }
                            className="h-8 rounded border border-slate-300 bg-white px-2 text-xs"
                          >
                            <option value="active">Đang hoạt động</option>
                            <option value="locked">Đang khóa</option>
                            <option value="inactive">Ngừng hoạt động</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              u.status === 'active'
                                ? 'text-emerald-700'
                                : u.status === 'locked'
                                  ? 'text-red-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                u.status === 'active'
                                  ? 'bg-emerald-600'
                                  : u.status === 'locked'
                                    ? 'bg-red-600'
                                    : 'bg-slate-400'
                              }`}
                            />
                            {USER_STATUS_LABELS[u.status] || u.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-xs text-slate-600">
                        {formatDateVn(u.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveEdit(u.id)}
                              className="rounded-md bg-[#0F2942] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                            >
                              {isBusy ? 'Đang lưu...' : 'Lưu'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingUserId(null)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-2.5">
                            <button
                              type="button"
                              disabled={Boolean(busyUserId)}
                              onClick={() => startEdit(u)}
                              className="text-xs font-medium text-[#0F2942] hover:underline disabled:opacity-50"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(busyUserId)}
                              onClick={() => void handleToggleLock(u)}
                              className={`text-xs font-medium hover:underline disabled:opacity-50 ${
                                u.status === 'active'
                                  ? 'text-red-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {u.status === 'active' ? 'Khóa' : 'Mở khóa'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {pagination.totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span className="tabular-nums">
                  Trang {pagination.page}/{pagination.totalPages} · Tổng{' '}
                  {pagination.total} tài khoản
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[34px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages || loading}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.totalPages, p + 1))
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
    </div>
  );
}
