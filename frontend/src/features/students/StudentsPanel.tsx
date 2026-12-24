'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ConfirmModal } from '@/shared/ui/ConfirmModal';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateVn } from '@/shared/utils/format';
import {
  archiveStudent,
  createStudent,
  fetchStudentCatalog,
  fetchStudents,
  Gender,
  PaginationMeta,
  StudentCatalog,
  StudentItem,
  StudentStatus,
  updateStudent,
} from './api';
import {
  calculateStudentAge,
  requiresGuardianConsent,
} from './student-rules';

const STATUS_LABELS: Record<StudentStatus, string> = {
  pending: 'Chờ duyệt',
  trial: 'Tập thử',
  active: 'Đang học',
  on_hold: 'Bảo lưu',
  locked: 'Đang khóa',
  archived: 'Đã lưu trữ',
};

interface StudentsPanelProps {
  canManage: boolean;
}

export function StudentsPanel({ canManage }: StudentsPanelProps) {
  const [catalog, setCatalog] = useState<StudentCatalog | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [archivingStudent, setArchivingStudent] = useState<StudentItem | null>(null);
  const [archivingBusy, setArchivingBusy] = useState(false);
  const [approvingStudent, setApprovingStudent] = useState<StudentItem | null>(null);
  const [approvingBusy, setApprovingBusy] = useState(false);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [phone, setPhone] = useState('');
  const [healthNote, setHealthNote] = useState('');
  const [branchId, setBranchId] = useState('');
  const [currentBeltId, setCurrentBeltId] = useState('');
  const [initialStatus, setInitialStatus] = useState<'pending' | 'trial' | 'active'>('active');
  const [guardianConsent, setGuardianConsent] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Load catalog once so changing branch/belt dropdown never triggers list reload
  useEffect(() => {
    let active = true;
    fetchStudentCatalog()
      .then((catRes) => {
        if (!active) return;
        setCatalog(catRes);
        if (catRes.branches[0]) {
          setBranchId((prev) => prev || catRes.branches[0].id);
        }
        if (catRes.beltRanks[0]) {
          setCurrentBeltId((prev) => prev || catRes.beltRanks[0].id);
        }
      })
      .catch((err) => {
        if (active) {
          setError(formatApiError(err, 'Không thể tải danh mục chi nhánh và cấp đai.'));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const listRes = await fetchStudents({
        page,
        pageSize: 20,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
      });
      setStudents(listRes.items);
      if (listRes.pagination) {
        setPagination(listRes.pagination);
      }
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải danh sách võ sinh.'));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const minAge = catalog?.settings.minIndependentStudentAge ?? 16;
  const computedAge = calculateStudentAge(dateOfBirth);
  const needsConsent = requiresGuardianConsent(dateOfBirth, minAge);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const effectiveBranchId = branchId || catalog?.branches[0]?.id || '';
    if (!effectiveBranchId) {
      setError('Chưa tải được danh sách chi nhánh. Vui lòng tải lại trang.');
      return;
    }

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Vui lòng nhập họ tên võ sinh.');
      return;
    }

    setSubmitting(true);
    try {
      await createStudent({
        branchId: effectiveBranchId,
        fullName: trimmedName,
        dateOfBirth,
        gender,
        phone: phone.trim() || undefined,
        healthNote: healthNote.trim() || undefined,
        currentBeltId: currentBeltId || undefined,
        guardianConsentConfirmed: guardianConsent,
        status: initialStatus,
      });
      setSuccess('Đã tạo hồ sơ học viên thành công.');
      setFullName('');
      setDateOfBirth('');
      setPhone('');
      setHealthNote('');
      setInitialStatus('active');
      setGuardianConsent(false);
      setShowForm(false);
      await loadStudents();
    } catch (err) {
      setError(formatApiError(err, 'Tạo hồ sơ võ sinh thất bại.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(
    student: StudentItem,
    nextStatus: StudentStatus,
    guardianConsentConfirmed?: boolean,
  ) {
    setError(null);
    setSuccess(null);
    try {
      await updateStudent(student.id, {
        status: nextStatus,
        ...(guardianConsentConfirmed ? { guardianConsentConfirmed: true } : {}),
      });
      setSuccess(
        `Đã chuyển trạng thái học viên "${student.fullName}" sang ${STATUS_LABELS[nextStatus]}.`,
      );
      await loadStudents();
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật trạng thái học viên.'));
    }
  }

  function handleApproveClick(student: StudentItem) {
    if (student.age < minAge && !student.consentGuardianAt) {
      setApprovingStudent(student);
      return;
    }
    void handleStatusChange(student, 'active');
  }

  async function confirmApproveWithConsent() {
    if (!approvingStudent) return;
    setApprovingBusy(true);
    try {
      await handleStatusChange(approvingStudent, 'active', true);
      setApprovingStudent(null);
    } finally {
      setApprovingBusy(false);
    }
  }

  async function confirmArchiveStudent() {
    if (!archivingStudent) return;
    setArchivingBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await archiveStudent(archivingStudent.id);
      setSuccess(res.message);
      setArchivingStudent(null);
      await loadStudents();
    } catch (err) {
      setError(formatApiError(err, 'Không thể lưu trữ hồ sơ võ sinh.'));
    } finally {
      setArchivingBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên, mã võ sinh, SĐT..."
            className="min-h-[44px] w-64 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          <select
            aria-label="Lọc theo trạng thái"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setShowForm((prev) => !prev);
            }}
            className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
          >
            {showForm ? 'Đóng biểu mẫu' : '+ Thêm võ sinh'}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <ToastBanner
        message={success}
        type="success"
        onDismiss={() => setSuccess(null)}
      />

      {canManage && showForm && (
        <form
          onSubmit={handleCreate}
          className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
        >
          <div>
            <label htmlFor="st-fullname" className="block text-sm font-medium text-slate-700">
              Họ và tên võ sinh *
            </label>
            <input
              id="st-fullname"
              required
              maxLength={150}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Minh Anh"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="st-dob" className="block text-sm font-medium text-slate-700">
              Ngày sinh * {computedAge !== null ? `(${computedAge} tuổi)` : ''}
            </label>
            <input
              id="st-dob"
              type="date"
              required
              min="1920-01-01"
              max={todayIso}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="st-branch" className="block text-sm font-medium text-slate-700">
              Chi nhánh *
            </label>
            <select
              id="st-branch"
              required
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {catalog?.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="st-belt" className="block text-sm font-medium text-slate-700">
              Cấp đai hiện tại
            </label>
            <select
              id="st-belt"
              value={currentBeltId}
              onChange={(e) => setCurrentBeltId(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {catalog?.beltRanks.map((belt) => (
                <option key={belt.id} value={belt.id}>
                  {belt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="st-gender" className="block text-sm font-medium text-slate-700">
              Giới tính
            </label>
            <select
              id="st-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </select>
          </div>

          <div>
            <label htmlFor="st-status" className="block text-sm font-medium text-slate-700">
              Trạng thái khởi tạo
            </label>
            <select
              id="st-status"
              value={initialStatus}
              onChange={(e) =>
                setInitialStatus(e.target.value as 'pending' | 'trial' | 'active')
              }
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="active">Đang học (Kích hoạt ngay)</option>
              <option value="trial">Tập thử</option>
              <option value="pending">Chờ duyệt</option>
            </select>
          </div>

          <div>
            <label htmlFor="st-phone" className="block text-sm font-medium text-slate-700">
              SĐT liên hệ / Phụ huynh
            </label>
            <input
              id="st-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0901234567"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="st-health" className="block text-sm font-medium text-slate-700">
              Ghi chú sức khỏe (tùy chọn)
            </label>
            <input
              id="st-health"
              value={healthNote}
              onChange={(e) => setHealthNote(e.target.value)}
              placeholder="Không bắt buộc..."
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div
            className={`sm:col-span-2 rounded-md border p-3 ${
              needsConsent
                ? 'border-amber-300 bg-amber-50'
                : 'border-slate-200 bg-white'
            }`}
          >
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={guardianConsent}
                onChange={(e) => setGuardianConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300"
              />
              <span>
                <strong className={needsConsent ? 'text-amber-900' : 'text-slate-900'}>
                  Xác nhận đồng ý của phụ huynh / người giám hộ
                </strong>{' '}
                {needsConsent ? (
                  <span className="ml-1 inline-block rounded bg-amber-200/80 px-1.5 py-0.5 text-[11px] font-semibold text-amber-950">
                    Bắt buộc ({computedAge} tuổi &lt; {minAge})
                  </span>
                ) : computedAge !== null ? (
                  <span className="text-xs text-slate-500">
                    (Không bắt buộc — học viên {computedAge} tuổi)
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">
                    (Bắt buộc khi kích hoạt học viên dưới {minAge} tuổi)
                  </span>
                )}
                <span className="mt-0.5 block text-xs text-slate-600">
                  Phụ huynh xác nhận đồng ý cho học viên tham gia tập luyện và lưu trữ hồ sơ tại CLB.
                </span>
              </span>
            </label>
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting || !catalog}
              className="min-h-[40px] rounded-md bg-[#0F2942] px-5 py-2 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-60"
            >
              {submitting ? 'Đang lưu...' : 'Lưu hồ sơ võ sinh'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-600">Đang tải danh sách võ sinh...</p>
      ) : students.length === 0 ? (
        <p className="text-sm text-slate-600">Chưa có hồ sơ võ sinh nào.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Mã VS</th>
                <th className="py-2 pr-4">Họ tên</th>
                <th className="py-2 pr-4">Tuổi / Ngày sinh</th>
                <th className="py-2 pr-4">Cấp đai</th>
                <th className="py-2 pr-4">Chi nhánh</th>
                <th className="py-2 pr-4">Trạng thái</th>
                {canManage && <th className="py-2">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((st) => (
                <tr key={st.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs font-semibold text-slate-700">
                    {st.studentCode}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">
                    {st.fullName}
                    {st.consentGuardianAt && (
                      <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                        Đã xác nhận phụ huynh
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">
                    {st.age} tuổi ({formatDateVn(st.dateOfBirth)})
                  </td>
                  <td className="py-2.5 pr-4 text-slate-700">
                    {st.currentBelt ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className="inline-block h-3 w-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: st.currentBelt.colorHex }}
                        />
                        {st.currentBelt.name}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">
                    {st.branch?.code || '—'}
                  </td>
                  <td className="py-2.5 pr-4">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                      {STATUS_LABELS[st.status] || st.status}
                    </span>
                  </td>
                  {canManage && (
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-2">
                        {(st.status === 'pending' || st.status === 'trial') && (
                          <button
                            type="button"
                            onClick={() => handleApproveClick(st)}
                            className="text-xs font-medium text-[#0F2942] hover:underline"
                          >
                            Duyệt học
                          </button>
                        )}
                        {st.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(st, 'on_hold')}
                            className="text-xs font-medium text-amber-700 hover:underline"
                          >
                            Bảo lưu
                          </button>
                        )}
                        {st.status === 'on_hold' && (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(st, 'active')}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            Học lại
                          </button>
                        )}
                        {st.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => setArchivingStudent(st)}
                            className="text-xs font-medium text-slate-600 hover:text-red-700 hover:underline"
                          >
                            Lưu trữ
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {pagination.total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
              <span className="tabular-nums">
                Hiển thị {students.length} / tổng {pagination.total} học viên (Trang{' '}
                {pagination.page}/{Math.max(1, pagination.totalPages)})
              </span>
              {pagination.totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages || loading}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                    className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmModal
        open={Boolean(approvingStudent)}
        title="Xác nhận phụ huynh & Duyệt học"
        description={
          approvingStudent
            ? `Học viên "${approvingStudent.fullName}" (${approvingStudent.age} tuổi, dưới ${minAge} tuổi) chưa ghi nhận xác nhận phụ huynh. Xác nhận phụ huynh đã đồng ý để kích hoạt hồ sơ Đang học?`
            : ''
        }
        confirmLabel="Xác nhận phụ huynh đồng ý & Duyệt"
        variant="primary"
        busy={approvingBusy}
        onConfirm={() => void confirmApproveWithConsent()}
        onCancel={() => setApprovingStudent(null)}
      />

      <ConfirmModal
        open={Boolean(archivingStudent)}
        title="Lưu trữ hồ sơ võ sinh"
        description={
          archivingStudent
            ? `Xác nhận chuyển hồ sơ võ sinh "${archivingStudent.fullName}" (${archivingStudent.studentCode}) sang trạng thái Đã lưu trữ? Toàn bộ lịch sử học tập và học phí vẫn được giữ nguyên.`
            : ''
        }
        confirmLabel="Xác nhận lưu trữ"
        variant="danger"
        busy={archivingBusy}
        onConfirm={() => void confirmArchiveStudent()}
        onCancel={() => setArchivingStudent(null)}
      />
    </div>
  );
}
