'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ConfirmModal } from '@/shared/ui/ConfirmModal';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateVn } from '@/shared/utils/format';
import {
  archiveStudent,
  createStudent,
  createStudentAccount,
  fetchStudentCatalog,
  fetchStudentDetail,
  fetchStudents,
  Gender,
  PaginationMeta,
  StudentCatalog,
  StudentItem,
  StudentStatus,
  updateStudent,
} from './api';
import { FamilyAccountItem, fetchFamilies } from './families-api';
import { FamilyAccountsPanel } from './FamilyAccountsPanel';
import {
  calculateStudentAge,
  getVnTodayIsoString,
  requiresGuardianConsent,
} from './student-rules';

function cleanDisplayName(fullName: string): string {
  return fullName.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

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
  const [subTab, setSubTab] = useState<'students' | 'families'>('students');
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

  // Student Detail / Edit / Issue Account modal state
  const [detailStudent, setDetailStudent] = useState<StudentItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [branchFamilies, setBranchFamilies] = useState<FamilyAccountItem[]>([]);
  const [editFullName, setEditFullName] = useState('');
  const [editGender, setEditGender] = useState<Gender>('male');
  const [editPhone, setEditPhone] = useState('');
  const [editBeltId, setEditBeltId] = useState('');
  const [editHealthNote, setEditHealthNote] = useState('');
  const [editFamilyId, setEditFamilyId] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);

  // Issue independent student login account
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPhone, setAccountPhone] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [issuingAccount, setIssuingAccount] = useState(false);

  const todayIso = getVnTodayIsoString();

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

  async function openStudentDetailModal(st: StudentItem) {
    setDetailStudent(st);
    setDetailLoading(true);
    setDetailError(null);
    setEditFullName(st.fullName);
    setEditGender(st.gender);
    setEditPhone(st.phone ?? '');
    setEditBeltId(st.currentBelt?.id ?? '');
    setEditHealthNote(st.healthNote ?? '');
    setEditFamilyId(st.familyAccountId ?? st.familyAccount?.id ?? '');
    setAccountEmail('');
    setAccountPhone(st.phone ?? '');
    setAccountPassword('');

    try {
      const [fullDetail, familiesRes] = await Promise.all([
        fetchStudentDetail(st.id),
        fetchFamilies({
          branchId: st.branch?.id,
          page: 1,
          pageSize: 100,
        }).catch(() => ({ items: [] as FamilyAccountItem[] })),
      ]);
      setDetailStudent(fullDetail);
      setEditFullName(fullDetail.fullName);
      setEditGender(fullDetail.gender);
      setEditPhone(fullDetail.phone ?? '');
      setEditBeltId(fullDetail.currentBelt?.id ?? '');
      setEditHealthNote(fullDetail.healthNote ?? '');
      setEditFamilyId(
        fullDetail.familyAccountId ?? fullDetail.familyAccount?.id ?? '',
      );
      setAccountPhone(fullDetail.phone ?? '');
      setBranchFamilies(familiesRes.items);
    } catch (err) {
      setDetailError(
        formatApiError(err, 'Không thể tải đầy đủ thông tin chi tiết võ sinh.'),
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleSaveStudentDetail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detailStudent || savingDetail) return;
    setDetailError(null);
    const trimmedName = editFullName.trim();
    if (!trimmedName) {
      setDetailError('Họ tên võ sinh không được để trống.');
      return;
    }

    setSavingDetail(true);
    try {
      const updated = await updateStudent(detailStudent.id, {
        fullName: trimmedName,
        gender: editGender,
        phone: editPhone.trim() ? editPhone.trim() : null,
        currentBeltId: editBeltId || undefined,
        healthNote: editHealthNote.trim() ? editHealthNote.trim() : null,
        familyAccountId: editFamilyId || null,
      });
      setDetailStudent(updated);
      setSuccess(`Đã cập nhật hồ sơ học viên "${updated.fullName}".`);
      await loadStudents();
    } catch (err) {
      setDetailError(
        formatApiError(err, 'Không thể cập nhật thông tin học viên.'),
      );
    } finally {
      setSavingDetail(false);
    }
  }

  async function handleIssueStudentAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detailStudent || issuingAccount) return;
    setDetailError(null);

    const trimmedEmail = accountEmail.trim();
    const trimmedPhone = accountPhone.trim();
    if (!trimmedEmail && !trimmedPhone) {
      setDetailError(
        'Vui lòng nhập ít nhất Email hoặc Số điện thoại cho tài khoản học viên.',
      );
      return;
    }
    if (accountPassword.length < 8) {
      setDetailError('Mật khẩu tài khoản học viên phải có ít nhất 8 ký tự.');
      return;
    }

    setIssuingAccount(true);
    try {
      const res = await createStudentAccount(detailStudent.id, {
        email: trimmedEmail || undefined,
        phone: trimmedPhone || undefined,
        password: accountPassword,
      });
      setSuccess(
        res.message ||
          `Đã cấp tài khoản đăng nhập cho học viên "${detailStudent.fullName}".`,
      );
      setAccountPassword('');
      const refreshed = await fetchStudentDetail(detailStudent.id);
      setDetailStudent(refreshed);
      await loadStudents();
    } catch (err) {
      setDetailError(
        formatApiError(err, 'Không thể cấp tài khoản học viên độc lập.'),
      );
    } finally {
      setIssuingAccount(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div
          role="tablist"
          aria-label="Phân mục quản lý học viên"
          className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'students'}
            onClick={() => setSubTab('students')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              subTab === 'students'
                ? 'bg-[#0F2942] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Danh sách học viên
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'families'}
            onClick={() => setSubTab('families')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              subTab === 'families'
                ? 'bg-[#0F2942] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tài khoản gia đình
          </button>
        </div>
      )}

      {canManage && subTab === 'families' ? (
        <FamilyAccountsPanel
          branches={catalog?.branches ?? []}
          onFamilyChanged={() => void loadStudents()}
        />
      ) : (
        <>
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
                        <button
                          type="button"
                          onClick={() => void openStudentDetailModal(st)}
                          className="text-xs font-medium text-[#0F2942] hover:underline"
                        >
                          Chi tiết / Sửa
                        </button>
                        {(st.status === 'pending' || st.status === 'trial') && (
                          <button
                            type="button"
                            onClick={() => handleApproveClick(st)}
                            className="text-xs font-medium text-emerald-700 hover:underline"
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

      {/* Modal Chi tiết / Sửa hồ sơ & Cấp tài khoản học viên */}
      {detailStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-detail-modal-title"
          onClick={() => {
            if (!savingDetail && !issuingAccount) setDetailStudent(null);
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h3
                  id="student-detail-modal-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Hồ sơ học viên — {detailStudent.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-700">
                    {detailStudent.studentCode}
                  </span>{' '}
                  · {detailStudent.age} tuổi ({formatDateVn(detailStudent.dateOfBirth)}) ·{' '}
                  {detailStudent.branch?.name || '—'} ·{' '}
                  {STATUS_LABELS[detailStudent.status] || detailStudent.status}
                </p>
              </div>
              <button
                type="button"
                disabled={savingDetail || issuingAccount}
                onClick={() => setDetailStudent(null)}
                aria-label="Đóng cửa sổ chi tiết học viên"
                className="min-h-[36px] min-w-[36px] rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {detailLoading && (
                <p className="text-xs text-slate-500">
                  Đang tải chi tiết hồ sơ...
                </p>
              )}

              {detailError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {detailError}
                </div>
              )}

              <form onSubmit={handleSaveStudentDetail} className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Thông tin hồ sơ
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-st-name"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Họ và tên *
                    </label>
                    <input
                      id="edit-st-name"
                      required
                      maxLength={150}
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-st-gender"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Giới tính
                    </label>
                    <select
                      id="edit-st-gender"
                      value={editGender}
                      onChange={(e) => setEditGender(e.target.value as Gender)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="male">Nam</option>
                      <option value="female">Nữ</option>
                      <option value="other">Khác</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="edit-st-phone"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Số điện thoại liên hệ
                    </label>
                    <input
                      id="edit-st-phone"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="0901234567"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-st-belt"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Cấp đai hiện tại
                    </label>
                    <select
                      id="edit-st-belt"
                      value={editBeltId}
                      onChange={(e) => setEditBeltId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Chưa phân đai</option>
                      {catalog?.beltRanks.map((belt) => (
                        <option key={belt.id} value={belt.id}>
                          {belt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="edit-st-family"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Tài khoản gia đình liên kết
                    </label>
                    <select
                      id="edit-st-family"
                      value={editFamilyId}
                      onChange={(e) => setEditFamilyId(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Chưa liên kết tài khoản gia đình</option>
                      {branchFamilies.map((fam) => (
                        <option key={fam.id} value={fam.id}>
                          {cleanDisplayName(fam.guardianName)} ({fam.phone})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="edit-st-health"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ghi chú sức khỏe
                    </label>
                    <input
                      id="edit-st-health"
                      value={editHealthNote}
                      onChange={(e) => setEditHealthNote(e.target.value)}
                      placeholder="Không có"
                      className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingDetail}
                    className="min-h-[38px] rounded-md bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
                  >
                    {savingDetail ? 'Đang lưu...' : 'Lưu thông tin hồ sơ'}
                  </button>
                </div>
              </form>

              {/* Cấp tài khoản học viên độc lập */}
              <div className="border-t border-slate-200 pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Tài khoản đăng nhập riêng của học viên
                </h4>
                {detailStudent.user || detailStudent.userId ? (
                  <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                    <p className="font-semibold">Học viên đã được cấp tài khoản đăng nhập</p>
                    <p className="mt-0.5 tabular-nums">
                      Thông tin đăng nhập:{' '}
                      {detailStudent.user?.email ||
                        detailStudent.user?.phone ||
                        'Đã liên kết'}
                      {detailStudent.user?.status
                        ? ` · Trạng thái: ${detailStudent.user.status === 'active' ? 'Đang hoạt động' : detailStudent.user.status === 'locked' ? 'Đang khóa' : 'Ngừng hoạt động'}`
                        : ''}
                    </p>
                  </div>
                ) : detailStudent.age < minAge ? (
                  <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    Học viên hiện {detailStudent.age} tuổi (dưới độ tuổi tối thiểu{' '}
                    {minAge} tuổi để dùng tài khoản riêng). Vui lòng liên kết học viên
                    vào <strong>Tài khoản gia đình</strong> để phụ huynh theo dõi.
                  </p>
                ) : (
                  <form
                    onSubmit={handleIssueStudentAccount}
                    className="mt-2 space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <p className="text-xs text-slate-600">
                      Học viên đủ {minAge} tuổi trở lên có thể được cấp tài khoản
                      riêng để xem lịch tập, điểm danh và học phí.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="acc-email"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Email
                        </label>
                        <input
                          id="acc-email"
                          type="email"
                          value={accountEmail}
                          onChange={(e) => setAccountEmail(e.target.value)}
                          placeholder="hocvien@email.com"
                          className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="acc-phone"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Số điện thoại
                        </label>
                        <input
                          id="acc-phone"
                          type="tel"
                          value={accountPhone}
                          onChange={(e) => setAccountPhone(e.target.value)}
                          placeholder="0901234567"
                          className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="acc-password"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          Mật khẩu (tối thiểu 8 ký tự) *
                        </label>
                        <input
                          id="acc-password"
                          type="password"
                          required
                          minLength={8}
                          value={accountPassword}
                          onChange={(e) => setAccountPassword(e.target.value)}
                          placeholder="••••••••"
                          className="mt-1 min-h-[38px] w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={issuingAccount}
                        className="min-h-[38px] rounded-md border border-[#0F2942] bg-white px-4 py-1.5 text-xs font-semibold text-[#0F2942] hover:bg-[#EEF4F9] disabled:opacity-60"
                      >
                        {issuingAccount
                          ? 'Đang cấp tài khoản...'
                          : 'Cấp tài khoản học viên'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
