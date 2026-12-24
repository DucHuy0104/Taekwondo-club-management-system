'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateVn } from '@/shared/utils/format';
import { UserStatus } from '@/features/auth/api';
import {
  BranchOption,
  fetchAllStudents,
  PaginationMeta,
  StudentItem,
} from './api';
import {
  createFamilyAccount,
  FamilyAccountItem,
  fetchFamilies,
  updateFamilyAccount,
} from './families-api';

const ACCOUNT_STATUS_LABELS: Record<UserStatus, string> = {
  active: 'Đang hoạt động',
  locked: 'Đang khóa',
  inactive: 'Ngừng hoạt động',
};

function cleanDisplayName(fullName: string): string {
  return fullName.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

interface FamilyAccountsPanelProps {
  branches: BranchOption[];
  onFamilyChanged?: () => void;
}

export function FamilyAccountsPanel({
  branches,
  onFamilyChanged,
}: FamilyAccountsPanelProps) {
  const [families, setFamilies] = useState<FamilyAccountItem[]>([]);
  const [allStudents, setAllStudents] = useState<StudentItem[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create form
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [guardianName, setGuardianName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Edit modal
  const [editingFamily, setEditingFamily] = useState<FamilyAccountItem | null>(
    null,
  );
  const [editGuardianName, setEditGuardianName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStatus, setEditStatus] = useState<UserStatus>('active');
  const [editStudentIds, setEditStudentIds] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [busyFamilyId, setBusyFamilyId] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && branches[0]) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadReferenceStudents = useCallback(async () => {
    try {
      const res = await fetchAllStudents();
      setAllStudents(res.items.filter((st) => st.status !== 'archived'));
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    void loadReferenceStudents();
  }, [loadReferenceStudents]);

  const loadFamilies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchFamilies({
        search: debouncedSearch || undefined,
        branchId: branchFilter || undefined,
        page,
        pageSize: 20,
      });
      setFamilies(res.items);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      setError(
        formatApiError(err, 'Không thể tải danh sách tài khoản gia đình.'),
      );
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, branchFilter, page]);

  useEffect(() => {
    void loadFamilies();
  }, [loadFamilies]);

  const createBranchStudents = useMemo(() => {
    if (!branchId) return [];
    return allStudents.filter((st) => st.branch?.id === branchId);
  }, [allStudents, branchId]);

  const editBranchStudents = useMemo(() => {
    if (!editingFamily) return [];
    return allStudents.filter((st) => st.branch?.id === editingFamily.branchId);
  }, [allStudents, editingFamily]);

  function toggleStudentSelection(
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) {
    setter((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleCreateFamily(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    setError(null);

    const effectiveBranchId = branchId || branches[0]?.id || '';
    if (!effectiveBranchId) {
      setError('Vui lòng chọn cơ sở cho tài khoản phụ huynh.');
      return;
    }
    if (!guardianName.trim()) {
      setError('Vui lòng nhập họ tên phụ huynh.');
      return;
    }
    if (!phone.trim()) {
      setError('Vui lòng nhập số điện thoại phụ huynh.');
      return;
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.');
      return;
    }

    setCreating(true);
    try {
      const res = await createFamilyAccount({
        branchId: effectiveBranchId,
        guardianName: guardianName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        password,
        studentIds: selectedStudentIds,
      });
      setToast(res.message || 'Đã tạo tài khoản gia đình thành công.');
      setGuardianName('');
      setPhone('');
      setEmail('');
      setPassword('');
      setSelectedStudentIds([]);
      setShowCreateForm(false);
      await Promise.all([loadFamilies(), loadReferenceStudents()]);
      onFamilyChanged?.();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo tài khoản gia đình.'));
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(family: FamilyAccountItem) {
    setEditingFamily(family);
    setEditGuardianName(cleanDisplayName(family.guardianName));
    setEditPhone(family.phone);
    setEditEmail(family.email ?? '');
    setEditStatus(family.user.status);
    setEditStudentIds(family.students.map((st) => st.id));
    setError(null);
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingFamily || savingEdit) return;
    setError(null);

    if (!editGuardianName.trim()) {
      setError('Họ tên phụ huynh không được để trống.');
      return;
    }
    if (!editPhone.trim()) {
      setError('Số điện thoại phụ huynh không được để trống.');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await updateFamilyAccount(editingFamily.id, {
        guardianName: editGuardianName.trim(),
        phone: editPhone.trim(),
        email: editEmail.trim() ? editEmail.trim() : null,
        status: editStatus,
        studentIds: editStudentIds,
      });
      setToast(res.message || 'Đã cập nhật tài khoản gia đình.');
      setEditingFamily(null);
      await Promise.all([loadFamilies(), loadReferenceStudents()]);
      onFamilyChanged?.();
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật tài khoản gia đình.'));
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleQuickToggleLock(family: FamilyAccountItem) {
    if (busyFamilyId) return;
    setError(null);
    setBusyFamilyId(family.id);
    const nextStatus: UserStatus =
      family.user.status === 'active' ? 'locked' : 'active';
    try {
      const res = await updateFamilyAccount(family.id, { status: nextStatus });
      const cleanName = cleanDisplayName(family.guardianName);
      setToast(
        res.message ||
          (nextStatus === 'locked'
            ? `Đã khóa tài khoản phụ huynh "${cleanName}".`
            : `Đã mở khóa tài khoản phụ huynh "${cleanName}".`),
      );
      await loadFamilies();
    } catch (err) {
      setError(
        formatApiError(err, 'Không thể cập nhật trạng thái tài khoản gia đình.'),
      );
    } finally {
      setBusyFamilyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast}
        type="success"
        onDismiss={() => setToast(null)}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên phụ huynh, SĐT, email..."
            className="min-h-[42px] w-64 rounded-md border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
          />
          <select
            aria-label="Lọc tài khoản gia đình theo cơ sở"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[42px] rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800"
          >
            <option value="">Tất cả cơ sở</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowCreateForm((prev) => !prev);
          }}
          className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
        >
          {showCreateForm ? 'Đóng biểu mẫu' : '+ Tạo tài khoản Phụ huynh'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleCreateFamily}
          className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="fam-branch"
                className="block text-xs font-semibold text-slate-700"
              >
                Cơ sở *
              </label>
              <select
                id="fam-branch"
                required
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setSelectedStudentIds([]);
                }}
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fam-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Họ tên phụ huynh *
              </label>
              <input
                id="fam-name"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="VD: Nguyễn Văn Hùng"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="fam-phone"
                className="block text-xs font-semibold text-slate-700"
              >
                Số điện thoại (đăng nhập) *
              </label>
              <input
                id="fam-phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901234567"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="fam-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Email (tùy chọn)
              </label>
              <input
                id="fam-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="phuhuynh@email.com"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="fam-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Mật khẩu đăng nhập (tối thiểu 8 ký tự) *
              </label>
              <input
                id="fam-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700">
              Liên kết học viên cùng cơ sở (chọn nhiều con nếu có) — đã chọn{' '}
              {selectedStudentIds.length}
            </p>
            {createBranchStudents.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">
                Chưa có học viên nào thuộc cơ sở này. Bạn có thể liên kết học
                viên sau.
              </p>
            ) : (
              <div className="mt-2 grid max-h-44 gap-1.5 overflow-y-auto rounded-md border border-slate-200 bg-white p-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {createBranchStudents.map((st) => {
                  const checked = selectedStudentIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className={`flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${
                        checked
                          ? 'border-[#0F2942] bg-[#EEF4F9] text-[#0F2942]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          toggleStudentSelection(st.id, setSelectedStudentIds)
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300"
                      />
                      <span className="truncate">
                        <span className="font-semibold">{st.fullName}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-500">
                          ({st.studentCode})
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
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
              {creating ? 'Đang tạo...' : 'Lưu tài khoản gia đình'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">
          Đang tải danh sách tài khoản gia đình...
        </p>
      ) : families.length === 0 ? (
        <p className="text-sm text-slate-500">
          Chưa có tài khoản gia đình nào.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Phụ huynh</th>
                <th className="py-2 pr-4">Liên hệ đăng nhập</th>
                <th className="py-2 pr-4">Cơ sở</th>
                <th className="py-2 pr-4">Học viên liên kết</th>
                <th className="py-2 pr-4">Trạng thái</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {families.map((fam) => (
                <tr key={fam.id} className="align-top hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4">
                    <div className="font-medium text-slate-900">
                      {cleanDisplayName(fam.guardianName)}
                    </div>
                    <div className="text-xs tabular-nums text-slate-500">
                      Tạo ngày {formatDateVn(fam.createdAt)}
                    </div>
                  </td>
                  <td className="py-2.5 pr-4 text-slate-700">
                    <div className="tabular-nums">{fam.phone}</div>
                    {fam.email && (
                      <div className="text-xs text-slate-500">{fam.email}</div>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-xs text-slate-600">
                    {fam.branch.code} — {fam.branch.name}
                  </td>
                  <td className="py-2.5 pr-4">
                    {fam.students.length === 0 ? (
                      <span className="text-xs text-slate-400">
                        Chưa liên kết con
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {fam.students.map((st) => (
                          <span
                            key={st.id}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
                          >
                            <span className="font-medium">{st.fullName}</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {st.studentCode}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        fam.user.status === 'active'
                          ? 'text-emerald-700'
                          : fam.user.status === 'locked'
                            ? 'text-red-700'
                            : 'text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          fam.user.status === 'active'
                            ? 'bg-emerald-600'
                            : fam.user.status === 'locked'
                              ? 'bg-red-600'
                              : 'bg-slate-400'
                        }`}
                      />
                      {ACCOUNT_STATUS_LABELS[fam.user.status] ||
                        fam.user.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex gap-2.5">
                      <button
                        type="button"
                        disabled={Boolean(busyFamilyId)}
                        onClick={() => openEditModal(fam)}
                        className="text-xs font-medium text-[#0F2942] hover:underline disabled:opacity-50"
                      >
                        Sửa / Liên kết con
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyFamilyId)}
                        onClick={() => void handleQuickToggleLock(fam)}
                        className={`text-xs font-medium hover:underline disabled:opacity-50 ${
                          fam.user.status === 'active'
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {busyFamilyId === fam.id
                          ? 'Đang xử lý...'
                          : fam.user.status === 'active'
                            ? 'Khóa'
                            : 'Mở khóa'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {pagination.totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Trang {pagination.page}/{pagination.totalPages} · Tổng{' '}
                {pagination.total} gia đình
              </span>
              <div className="flex gap-2">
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

      {/* Modal sửa tài khoản gia đình */}
      {editingFamily && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-family-title"
          onClick={() => {
            if (!savingEdit) setEditingFamily(null);
          }}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3
                  id="edit-family-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Cập nhật tài khoản gia đình —{' '}
                  {cleanDisplayName(editingFamily.guardianName)}
                </h3>
                <p className="text-xs text-slate-500">
                  Cơ sở: {editingFamily.branch.code} — {editingFamily.branch.name}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingFamily(null)}
                aria-label="Đóng cửa sổ sửa tài khoản gia đình"
                className="min-h-[36px] min-w-[36px] rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSaveEdit}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-fam-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Họ tên phụ huynh *
                  </label>
                  <input
                    id="edit-fam-name"
                    required
                    value={editGuardianName}
                    onChange={(e) => setEditGuardianName(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-fam-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Số điện thoại *
                  </label>
                  <input
                    id="edit-fam-phone"
                    required
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-fam-email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Email
                  </label>
                  <input
                    id="edit-fam-email"
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-fam-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Trạng thái tài khoản
                  </label>
                  <select
                    id="edit-fam-status"
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as UserStatus)
                    }
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="locked">Đang khóa</option>
                    <option value="inactive">Ngừng hoạt động</option>
                  </select>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">
                  Danh sách học viên liên kết (cùng cơ sở) — đã chọn{' '}
                  {editStudentIds.length}
                </p>
                {editBranchStudents.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Không có học viên nào ở cơ sở này.
                  </p>
                ) : (
                  <div className="mt-2 grid max-h-48 gap-1.5 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-2">
                    {editBranchStudents.map((st) => {
                      const checked = editStudentIds.includes(st.id);
                      return (
                        <label
                          key={st.id}
                          className={`flex cursor-pointer items-center gap-2 rounded border px-2.5 py-1.5 text-xs ${
                            checked
                              ? 'border-[#0F2942] bg-[#EEF4F9] text-[#0F2942]'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleStudentSelection(st.id, setEditStudentIds)
                            }
                            className="h-3.5 w-3.5 rounded border-slate-300"
                          />
                          <span className="truncate">
                            <span className="font-semibold">{st.fullName}</span>{' '}
                            <span className="font-mono text-[11px] text-slate-500">
                              ({st.studentCode})
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingFamily(null)}
                  className="min-h-[38px] rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="min-h-[38px] rounded-md bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
                >
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
