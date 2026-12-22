'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/shared/api/client';
import { formatDateVn } from '@/shared/utils/format';
import {
  archiveStudent,
  createStudent,
  fetchStudentCatalog,
  fetchStudents,
  Gender,
  StudentCatalog,
  StudentItem,
  StudentStatus,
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
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [phone, setPhone] = useState('');
  const [healthNote, setHealthNote] = useState('');
  const [branchId, setBranchId] = useState('');
  const [currentBeltId, setCurrentBeltId] = useState('');
  const [initialStatus, setInitialStatus] = useState<'pending' | 'trial' | 'active'>('active');
  const [guardianConsent, setGuardianConsent] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catRes, listRes] = await Promise.all([
        fetchStudentCatalog(),
        fetchStudents({ search: search.trim() || undefined, status: statusFilter || undefined }),
      ]);
      setCatalog(catRes);
      setStudents(listRes.items);
      if (!branchId && catRes.branches[0]) {
        setBranchId(catRes.branches[0].id);
      }
      if (!currentBeltId && catRes.beltRanks[0]) {
        setCurrentBeltId(catRes.beltRanks[0].id);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.message || 'Không thể tải danh sách võ sinh.');
    } finally {
      setLoading(false);
    }
  }, [branchId, currentBeltId, search, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const minAge = catalog?.settings.minIndependentStudentAge ?? 16;
  const computedAge = calculateStudentAge(dateOfBirth);
  const needsConsent = requiresGuardianConsent(dateOfBirth, minAge);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    try {
      await createStudent({
        branchId,
        fullName,
        dateOfBirth,
        gender,
        phone: phone || undefined,
        healthNote: healthNote || undefined,
        currentBeltId: currentBeltId || undefined,
        guardianConsentConfirmed: guardianConsent,
        status: initialStatus,
      });
      setSuccess('Đã tạo hồ sơ võ sinh thành công.');
      setFullName('');
      setDateOfBirth('');
      setPhone('');
      setHealthNote('');
      setGuardianConsent(false);
      setShowForm(false);
      await loadData();
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.message || 'Tạo hồ sơ võ sinh thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleArchive(student: StudentItem) {
    if (
      !window.confirm(
        `Lưu trữ hồ sơ võ sinh "${student.fullName}"? Hồ sơ vẫn được giữ trong lịch sử (BR-05).`,
      )
    ) {
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      const res = await archiveStudent(student.id);
      setSuccess(res.message);
      await loadData();
    } catch (err) {
      const apiErr = err as ApiError;
      setError(apiErr?.message || 'Không thể lưu trữ hồ sơ võ sinh.');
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
            onChange={(e) => setStatusFilter(e.target.value)}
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
            onClick={() => setShowForm((prev) => !prev)}
            className="min-h-[44px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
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

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {success}
        </div>
      )}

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
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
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
              <option value="trial">Tập thử (Trial)</option>
              <option value="pending">Chờ duyệt (Pending)</option>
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

          {needsConsent && (
            <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <label className="flex items-start gap-2 text-sm text-amber-900">
                <input
                  type="checkbox"
                  checked={guardianConsent}
                  onChange={(e) => setGuardianConsent(e.target.checked)}
                  className="mt-1 h-4 w-4"
                />
                <span>
                  <strong>Xác nhận đồng ý của phụ huynh/người giám hộ (BR-04):</strong>{' '}
                  Võ sinh dưới {minAge} tuổi cần sự đồng ý của phụ huynh để kích hoạt hồ sơ
                  và lưu trữ dữ liệu theo quy định bảo vệ trẻ em.
                </span>
              </label>
            </div>
          )}

          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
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
                        Có Consent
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
                      {st.status !== 'archived' && (
                        <button
                          type="button"
                          onClick={() => void handleArchive(st)}
                          className="text-xs font-medium text-slate-600 hover:text-red-700 hover:underline"
                        >
                          Lưu trữ
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
