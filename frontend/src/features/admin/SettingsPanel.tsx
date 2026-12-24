'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateVn } from '@/shared/utils/format';
import {
  BranchRecord,
  createBranch,
  fetchSettingsOverview,
  RecordStatus,
  updateBranch,
  updateSystemSettings,
} from './api';
import {
  buildSettingsDraft,
  CLUB_SETTING_DEFINITIONS,
  SettingKey,
  validateSettingsDraft,
} from './settings-utils';

const BRANCH_STATUS_LABELS: Record<RecordStatus, string> = {
  active: 'Đang hoạt động',
  inactive: 'Ngừng hoạt động',
};

export function SettingsPanel() {
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [settingsDraft, setSettingsDraft] = useState<Record<SettingKey, string>>(
    () => buildSettingsDraft([]),
  );
  const [settingErrors, setSettingErrors] = useState<
    Partial<Record<SettingKey, string>>
  >({});

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [savingSettings, setSavingSettings] = useState(false);

  // Create branch form
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchFieldError, setBranchFieldError] = useState<string | null>(null);
  const [creatingBranch, setCreatingBranch] = useState(false);

  // Edit branch state
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [editBranchName, setEditBranchName] = useState('');
  const [editBranchAddress, setEditBranchAddress] = useState('');
  const [editBranchStatus, setEditBranchStatus] =
    useState<RecordStatus>('active');
  const [updatingBranchId, setUpdatingBranchId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSettingsOverview();
      setBranches(res.branches);
      setSettingsDraft(buildSettingsDraft(res.settings));
      setSettingErrors({});
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải cấu hình hệ thống và cơ sở.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleSettingChange(key: SettingKey, value: string) {
    setSettingsDraft((prev) => ({ ...prev, [key]: value }));
    setSettingErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  async function handleSaveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingSettings) return;
    setError(null);

    const validationErrors = validateSettingsDraft(settingsDraft);
    setSettingErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setSavingSettings(true);
    try {
      const payload = CLUB_SETTING_DEFINITIONS.map((def) => ({
        key: def.key,
        value: settingsDraft[def.key].trim(),
      }));
      const res = await updateSystemSettings(payload);
      setSettingsDraft(buildSettingsDraft(res.settings));
      setToast({
        type: 'success',
        message: res.message || 'Đã lưu cài đặt vận hành CLB thành công.',
      });
    } catch (err) {
      const msg = formatApiError(err, 'Không thể lưu cài đặt hệ thống.');
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateBranch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creatingBranch) return;
    setBranchFieldError(null);
    setError(null);

    const trimmedCode = branchCode.trim().toUpperCase();
    const trimmedName = branchName.trim();
    if (!trimmedCode) {
      setBranchFieldError('Vui lòng nhập mã cơ sở (VD: CN-03).');
      return;
    }
    if (!trimmedName) {
      setBranchFieldError('Vui lòng nhập tên cơ sở.');
      return;
    }

    setCreatingBranch(true);
    try {
      const res = await createBranch({
        code: trimmedCode,
        name: trimmedName,
        address: branchAddress.trim() || undefined,
      });
      setToast({
        type: 'success',
        message: res.message || `Đã thêm cơ sở "${res.branch.name}".`,
      });
      setBranchCode('');
      setBranchName('');
      setBranchAddress('');
      setShowCreateBranch(false);
      await loadData();
    } catch (err) {
      const msg = formatApiError(err, 'Không thể tạo cơ sở mới.');
      setBranchFieldError(msg);
    } finally {
      setCreatingBranch(false);
    }
  }

  function startEditBranch(branch: BranchRecord) {
    setEditingBranchId(branch.id);
    setEditBranchName(branch.name);
    setEditBranchAddress(branch.address ?? '');
    setEditBranchStatus(branch.status);
    setError(null);
  }

  async function handleSaveBranchEdit(branchId: string) {
    if (updatingBranchId) return;
    const trimmedName = editBranchName.trim();
    if (!trimmedName) {
      setError('Tên cơ sở không được để trống.');
      return;
    }

    setUpdatingBranchId(branchId);
    setError(null);
    try {
      const res = await updateBranch(branchId, {
        name: trimmedName,
        address: editBranchAddress.trim(),
        status: editBranchStatus,
      });
      setToast({
        type: 'success',
        message: res.message || 'Đã cập nhật thông tin cơ sở.',
      });
      setEditingBranchId(null);
      await loadData();
    } catch (err) {
      const msg = formatApiError(err, 'Không thể cập nhật cơ sở.');
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setUpdatingBranchId(null);
    }
  }

  async function handleToggleBranchStatus(branch: BranchRecord) {
    if (updatingBranchId) return;
    const nextStatus: RecordStatus =
      branch.status === 'active' ? 'inactive' : 'active';
    setUpdatingBranchId(branch.id);
    setError(null);
    try {
      const res = await updateBranch(branch.id, { status: nextStatus });
      setToast({
        type: 'success',
        message:
          res.message ||
          `Đã chuyển cơ sở "${branch.name}" sang ${BRANCH_STATUS_LABELS[nextStatus]}.`,
      });
      await loadData();
    } catch (err) {
      const msg = formatApiError(err, 'Không thể thay đổi trạng thái cơ sở.');
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setUpdatingBranchId(null);
    }
  }

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast?.message ?? null}
        type={toast?.type ?? 'success'}
        onDismiss={() => setToast(null)}
      />

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Khối 1: Tham số vận hành CLB */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Tham số vận hành CLB
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Các quy tắc áp dụng chung cho điểm danh, cảnh báo vắng, độ tuổi học
              viên và thu học phí.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading || savingSettings}
            className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Làm mới
          </button>
        </div>

        {loading ? (
          <p className="p-5 text-sm text-slate-500">Đang tải cài đặt hệ thống...</p>
        ) : (
          <form onSubmit={handleSaveSettings} noValidate className="p-5">
            <div className="grid gap-4 md:grid-cols-2">
              {CLUB_SETTING_DEFINITIONS.map((def) => {
                const inputId = `setting-${def.key}`;
                const fieldError = settingErrors[def.key];

                if (def.inputType === 'boolean') {
                  const checked = settingsDraft[def.key] === 'true';
                  return (
                    <div
                      key={def.key}
                      className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <label
                        htmlFor={inputId}
                        className="flex cursor-pointer items-start gap-3"
                      >
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            handleSettingChange(
                              def.key,
                              e.target.checked ? 'true' : 'false',
                            )
                          }
                          className="mt-0.5 h-4 w-4 rounded border-slate-300"
                        />
                        <div>
                          <span className="block text-sm font-medium text-slate-900">
                            {def.label}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {def.helperText}
                          </span>
                          <span
                            className={`mt-1.5 inline-block rounded px-2 py-0.5 text-[11px] font-semibold ${
                              checked
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {checked ? 'Đang bật bảo trì' : 'Hoạt động bình thường'}
                          </span>
                        </div>
                      </label>
                      {fieldError && (
                        <p className="mt-1.5 text-xs text-red-600">{fieldError}</p>
                      )}
                    </div>
                  );
                }

                if (def.inputType === 'enum') {
                  return (
                    <div
                      key={def.key}
                      className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5"
                    >
                      <label
                        htmlFor={inputId}
                        className="block text-sm font-medium text-slate-900"
                      >
                        {def.label}
                      </label>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {def.helperText}
                      </p>
                      <select
                        id={inputId}
                        value={settingsDraft[def.key]}
                        onChange={(e) =>
                          handleSettingChange(def.key, e.target.value)
                        }
                        className="mt-2 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                      >
                        {def.options?.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      {fieldError && (
                        <p className="mt-1.5 text-xs text-red-600">{fieldError}</p>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={def.key}
                    className="rounded-md border border-slate-200 bg-slate-50/70 p-3.5"
                  >
                    <label
                      htmlFor={inputId}
                      className="block text-sm font-medium text-slate-900"
                    >
                      {def.label}
                    </label>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {def.helperText}
                    </p>
                    <input
                      id={inputId}
                      type="number"
                      min={def.min}
                      max={def.max}
                      step={1}
                      value={settingsDraft[def.key]}
                      onChange={(e) =>
                        handleSettingChange(def.key, e.target.value)
                      }
                      className="mt-2 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                    />
                    {fieldError && (
                      <p className="mt-1.5 text-xs text-red-600">{fieldError}</p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex justify-end border-t border-slate-200 pt-4">
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[42px] rounded-md bg-[#0F2942] px-5 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
              >
                {savingSettings ? 'Đang lưu cài đặt...' : 'Lưu cài đặt'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Khối 2: Danh sách Chi nhánh / Cơ sở */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Danh sách Chi nhánh / Cơ sở ({branches.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Quản lý các điểm tập và địa chỉ chi nhánh thuộc Câu lạc bộ.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBranchFieldError(null);
              setShowCreateBranch((prev) => !prev);
            }}
            className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163A5C]"
          >
            {showCreateBranch ? 'Đóng biểu mẫu' : '+ Thêm cơ sở'}
          </button>
        </div>

        {showCreateBranch && (
          <form
            onSubmit={handleCreateBranch}
            className="border-b border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="new-branch-code"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Mã cơ sở *
                </label>
                <input
                  id="new-branch-code"
                  type="text"
                  maxLength={32}
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="VD: CN-03"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm uppercase text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="new-branch-name"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Tên cơ sở *
                </label>
                <input
                  id="new-branch-name"
                  type="text"
                  maxLength={150}
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="VD: Cơ sở 3 - Thủ Đức"
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
                />
              </div>
              <div>
                <label
                  htmlFor="new-branch-address"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Địa chỉ (tùy chọn)
                </label>
                <input
                  id="new-branch-address"
                  type="text"
                  maxLength={255}
                  value={branchAddress}
                  onChange={(e) => setBranchAddress(e.target.value)}
                  placeholder="Số nhà, đường, quận/huyện..."
                  className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900"
                />
              </div>
            </div>

            {branchFieldError && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {branchFieldError}
              </p>
            )}

            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateBranch(false)}
                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creatingBranch}
                className="min-h-[38px] rounded-md bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
              >
                {creatingBranch ? 'Đang thêm...' : 'Lưu cơ sở mới'}
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="p-5 text-sm text-slate-500">Đang tải danh sách cơ sở...</p>
        ) : branches.length === 0 ? (
          <p className="p-5 text-sm text-slate-500">Chưa có cơ sở nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Mã cơ sở</th>
                  <th className="px-4 py-2.5">Tên cơ sở</th>
                  <th className="px-4 py-2.5">Địa chỉ</th>
                  <th className="px-4 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5">Ngày tạo</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branches.map((branch) => {
                  const isEditing = editingBranchId === branch.id;
                  const isBusy = updatingBranchId === branch.id;
                  return (
                    <tr key={branch.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">
                        {branch.code}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-900">
                        {isEditing ? (
                          <input
                            aria-label="Sửa tên cơ sở"
                            value={editBranchName}
                            onChange={(e) => setEditBranchName(e.target.value)}
                            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                          />
                        ) : (
                          branch.name
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {isEditing ? (
                          <input
                            aria-label="Sửa địa chỉ cơ sở"
                            value={editBranchAddress}
                            onChange={(e) =>
                              setEditBranchAddress(e.target.value)
                            }
                            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                          />
                        ) : (
                          branch.address || 'Chưa cập nhật'
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <select
                            aria-label="Sửa trạng thái cơ sở"
                            value={editBranchStatus}
                            onChange={(e) =>
                              setEditBranchStatus(e.target.value as RecordStatus)
                            }
                            className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs"
                          >
                            <option value="active">Đang hoạt động</option>
                            <option value="inactive">Ngừng hoạt động</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              branch.status === 'active'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                branch.status === 'active'
                                  ? 'bg-emerald-600'
                                  : 'bg-slate-400'
                              }`}
                            />
                            {BRANCH_STATUS_LABELS[branch.status] || branch.status}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-xs text-slate-500">
                        {formatDateVn(branch.createdAt)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {isEditing ? (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveBranchEdit(branch.id)}
                              className="rounded-md bg-[#0F2942] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                            >
                              {isBusy ? 'Đang lưu...' : 'Lưu'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setEditingBranchId(null)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              disabled={Boolean(updatingBranchId)}
                              onClick={() => startEditBranch(branch)}
                              className="text-xs font-medium text-[#0F2942] hover:underline disabled:opacity-50"
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(updatingBranchId)}
                              onClick={() => void handleToggleBranchStatus(branch)}
                              className={`text-xs font-medium hover:underline disabled:opacity-50 ${
                                branch.status === 'active'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {branch.status === 'active'
                                ? 'Ngừng hoạt động'
                                : 'Kích hoạt lại'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
