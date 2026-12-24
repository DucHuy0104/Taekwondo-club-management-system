'use client';

import { FormEvent, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { BeltRankOption, BranchOption } from '@/features/students/api';
import {
  createInstructor,
  InstructorItem,
  updateInstructor,
} from './api';

function cleanDisplayName(name: string): string {
  return name.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

function parseCertificatesInput(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

interface InstructorsSubPanelProps {
  instructors: InstructorItem[];
  branches: BranchOption[];
  beltRanks: BeltRankOption[];
  onChanged: () => Promise<void>;
}

export function InstructorsSubPanel({
  instructors,
  branches,
  beltRanks,
  onChanged,
}: InstructorsSubPanelProps) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Create form fields
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [beltRankId, setBeltRankId] = useState('');
  const [certificatesText, setCertificatesText] = useState('');

  // Edit modal fields
  const [editing, setEditing] = useState<InstructorItem | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editBranchId, setEditBranchId] = useState('');
  const [editBeltRankId, setEditBeltRankId] = useState('');
  const [editCertificatesText, setEditCertificatesText] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'inactive'>('active');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    if (!branchId && branches[0]) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    setError(null);

    const effectiveBranchId = branchId || branches[0]?.id || '';
    if (!effectiveBranchId) {
      setError('Vui lòng chọn cơ sở công tác cho HLV.');
      return;
    }
    if (!fullName.trim()) {
      setError('Vui lòng nhập họ tên Huấn luyện viên.');
      return;
    }
    if (!email.trim()) {
      setError('Vui lòng nhập email đăng nhập của HLV.');
      return;
    }
    if (password.length < 8) {
      setError('Mật khẩu phải có ít nhất 8 ký tự.');
      return;
    }

    setCreating(true);
    try {
      const certs = parseCertificatesInput(certificatesText);
      await createInstructor({
        branchId: effectiveBranchId,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        beltRankId: beltRankId || undefined,
        certificates: certs.length > 0 ? certs : undefined,
      });
      setToast(`Đã thêm Huấn luyện viên "${fullName.trim()}" thành công.`);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setBeltRankId('');
      setCertificatesText('');
      setShowCreateForm(false);
      await onChanged();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo hồ sơ Huấn luyện viên.'));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(inst: InstructorItem) {
    setEditing(inst);
    setEditFullName(cleanDisplayName(inst.user.fullName));
    setEditPhone(inst.user.phone ?? '');
    setEditBranchId(inst.branchId);
    setEditBeltRankId(inst.beltRank?.id ?? '');
    setEditCertificatesText(
      Array.isArray(inst.certificates) ? inst.certificates.join(', ') : '',
    );
    setEditStatus(inst.status === 'inactive' ? 'inactive' : 'active');
    setError(null);
  }

  async function handleSaveEdit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || savingEdit) return;
    setError(null);
    if (!editFullName.trim()) {
      setError('Họ tên Huấn luyện viên không được để trống.');
      return;
    }

    setSavingEdit(true);
    try {
      const res = await updateInstructor(editing.id, {
        fullName: editFullName.trim(),
        phone: editPhone.trim() ? editPhone.trim() : null,
        branchId: editBranchId || undefined,
        beltRankId: editBeltRankId || null,
        certificates: parseCertificatesInput(editCertificatesText),
        status: editStatus,
      });
      setToast(res.message || 'Đã cập nhật hồ sơ Huấn luyện viên.');
      setEditing(null);
      await onChanged();
    } catch (err) {
      setError(
        formatApiError(err, 'Không thể cập nhật thông tin Huấn luyện viên.'),
      );
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast}
        type="success"
        onDismiss={() => setToast(null)}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Đội ngũ Huấn luyện viên ({instructors.length})
          </h3>
          <p className="text-xs text-slate-500">
            Quản lý hồ sơ, đẳng cấp đai, chứng chỉ và cơ sở phụ trách của HLV.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowCreateForm((prev) => !prev);
          }}
          className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
        >
          {showCreateForm ? 'Đóng biểu mẫu' : '+ Thêm HLV'}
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
          onSubmit={handleCreate}
          className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="inst-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Họ và tên HLV *
              </label>
              <input
                id="inst-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Trần Minh Tuấn"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="inst-email"
                className="block text-xs font-semibold text-slate-700"
              >
                Email đăng nhập *
              </label>
              <input
                id="inst-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hlv.tuan@taekwondo.local"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="inst-phone"
                className="block text-xs font-semibold text-slate-700"
              >
                Số điện thoại
              </label>
              <input
                id="inst-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0902223344"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="inst-password"
                className="block text-xs font-semibold text-slate-700"
              >
                Mật khẩu (tối thiểu 8 ký tự) *
              </label>
              <input
                id="inst-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="inst-branch"
                className="block text-xs font-semibold text-slate-700"
              >
                Cơ sở công tác *
              </label>
              <select
                id="inst-branch"
                required
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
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
                htmlFor="inst-belt"
                className="block text-xs font-semibold text-slate-700"
              >
                Cấp đai / Đẳng cấp
              </label>
              <select
                id="inst-belt"
                value={beltRankId}
                onChange={(e) => setBeltRankId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">-- Chọn cấp đai --</option>
                {beltRanks.map((belt) => (
                  <option key={belt.id} value={belt.id}>
                    {belt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label
                htmlFor="inst-certs"
                className="block text-xs font-semibold text-slate-700"
              >
                Chứng chỉ chuyên môn (phân cách bằng dấu phẩy)
              </label>
              <input
                id="inst-certs"
                value={certificatesText}
                onChange={(e) => setCertificatesText(e.target.value)}
                placeholder="VD: HLV Quốc gia Cấp 1, Trọng tài Quyền WT"
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              />
            </div>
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
              {creating ? 'Đang lưu...' : 'Lưu hồ sơ HLV'}
            </button>
          </div>
        </form>
      )}

      {instructors.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có Huấn luyện viên nào.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="py-2 pr-4">Huấn luyện viên</th>
                <th className="py-2 pr-4">Liên hệ</th>
                <th className="py-2 pr-4">Cơ sở</th>
                <th className="py-2 pr-4">Cấp đai</th>
                <th className="py-2 pr-4">Chứng chỉ</th>
                <th className="py-2 pr-4">Trạng thái</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {instructors.map((inst) => {
                const branchLabel =
                  inst.branch?.name ||
                  branches.find((b) => b.id === inst.branchId)?.name ||
                  '—';
                const status = inst.status === 'inactive' ? 'inactive' : 'active';
                return (
                  <tr key={inst.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {cleanDisplayName(inst.user.fullName)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">
                      <div>{inst.user.email || '—'}</div>
                      {inst.user.phone && (
                        <div className="tabular-nums text-slate-500">
                          {inst.user.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700">
                      {branchLabel}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-700">
                      {inst.beltRank ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-slate-300"
                            style={{ backgroundColor: inst.beltRank.colorHex }}
                            aria-hidden="true"
                          />
                          {inst.beltRank.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-slate-600">
                      {Array.isArray(inst.certificates) &&
                      inst.certificates.length > 0
                        ? inst.certificates.join(', ')
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          status === 'active'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            status === 'active'
                              ? 'bg-emerald-600'
                              : 'bg-slate-400'
                          }`}
                        />
                        {status === 'active'
                          ? 'Đang hoạt động'
                          : 'Ngừng hoạt động'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(inst)}
                        className="text-xs font-medium text-[#0F2942] hover:underline"
                      >
                        Sửa
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-instructor-title"
          onClick={() => {
            if (!savingEdit) setEditing(null);
          }}
        >
          <div
            className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3
                id="edit-instructor-title"
                className="text-sm font-semibold text-slate-900"
              >
                Cập nhật hồ sơ Huấn luyện viên
              </h3>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditing(null)}
                aria-label="Đóng cửa sổ sửa HLV"
                className="min-h-[36px] min-w-[36px] rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-inst-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Họ và tên HLV *
                  </label>
                  <input
                    id="edit-inst-name"
                    required
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inst-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Số điện thoại
                  </label>
                  <input
                    id="edit-inst-phone"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inst-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Trạng thái
                  </label>
                  <select
                    id="edit-inst-status"
                    value={editStatus}
                    onChange={(e) =>
                      setEditStatus(e.target.value as 'active' | 'inactive')
                    }
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="active">Đang hoạt động</option>
                    <option value="inactive">Ngừng hoạt động</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-inst-branch"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cơ sở công tác
                  </label>
                  <select
                    id="edit-inst-branch"
                    value={editBranchId}
                    onChange={(e) => setEditBranchId(e.target.value)}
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
                    htmlFor="edit-inst-belt"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cấp đai
                  </label>
                  <select
                    id="edit-inst-belt"
                    value={editBeltRankId}
                    onChange={(e) => setEditBeltRankId(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Chưa gắn cấp đai</option>
                    {beltRanks.map((belt) => (
                      <option key={belt.id} value={belt.id}>
                        {belt.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-inst-certs"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Chứng chỉ (phân cách bằng dấu phẩy)
                  </label>
                  <input
                    id="edit-inst-certs"
                    value={editCertificatesText}
                    onChange={(e) => setEditCertificatesText(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditing(null)}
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
