'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { formatVnd } from '@/shared/utils/format';
import { BILLING_CYCLE_LABELS } from '@/features/billing/billing-utils';
import { formatDayOfWeekVn } from '@/features/classes/class-utils';
import { Gender } from '@/features/students/api';
import {
  calculateStudentAge,
  getVnTodayIsoString,
  requiresGuardianConsent,
} from '@/features/students/student-rules';
import {
  fetchPublicCatalog,
  PublicCatalogResponse,
  PublicRegistrationResponse,
  PublicRegistrationType,
  submitPublicRegistration,
} from './api';

const PHONE_REGEX = /^[0-9+\-\s().]{8,20}$/;

const REGISTRATION_STATUS_LABELS: Record<string, string> = {
  trial: 'Đăng ký tập thử',
  pending: 'Chờ Chủ CLB duyệt',
  active: 'Đang học',
};

interface FieldErrors {
  branchId?: string;
  fullName?: string;
  dateOfBirth?: string;
  phone?: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianConsentConfirmed?: string;
}

export function PublicRegistrationForm() {
  const [catalog, setCatalog] = useState<PublicCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [registrationType, setRegistrationType] =
    useState<PublicRegistrationType>('trial');
  const [branchId, setBranchId] = useState('');
  const [desiredClassId, setDesiredClassId] = useState('');
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [phone, setPhone] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianConsentConfirmed, setGuardianConsentConfirmed] =
    useState(false);
  const [healthNote, setHealthNote] = useState('');

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<PublicRegistrationResponse | null>(null);

  const todayIso = useMemo(() => getVnTodayIsoString(), []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const data = await fetchPublicCatalog();
      setCatalog(data);
      if (data.branches[0]) {
        setBranchId((prev) => prev || data.branches[0].id);
      }
    } catch (err) {
      setCatalogError(
        formatApiError(
          err,
          'Không thể tải thông tin cơ sở, lớp học và học phí tham khảo.',
        ),
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const branchClasses = useMemo(() => {
    if (!catalog) return [];
    if (!branchId) return catalog.classes;
    return catalog.classes.filter((cls) => cls.branchId === branchId);
  }, [catalog, branchId]);

  const branchPlans = useMemo(() => {
    if (!catalog) return [];
    if (!branchId) return catalog.tuitionPlans;
    return catalog.tuitionPlans.filter((plan) => plan.branchId === branchId);
  }, [catalog, branchId]);

  const minAge = catalog?.minIndependentStudentAge ?? 16;
  const computedAge = calculateStudentAge(dateOfBirth);
  const needsGuardian = requiresGuardianConsent(dateOfBirth, minAge);

  function handleBranchChange(nextBranchId: string) {
    setBranchId(nextBranchId);
    setDesiredClassId('');
    setFieldErrors((prev) => ({ ...prev, branchId: undefined }));
  }

  function validateForm(): FieldErrors {
    const errors: FieldErrors = {};
    if (!branchId) {
      errors.branchId = 'Vui lòng chọn cơ sở tập luyện.';
    }
    if (!fullName.trim()) {
      errors.fullName = 'Vui lòng nhập họ và tên học viên.';
    }
    if (!dateOfBirth) {
      errors.dateOfBirth = 'Vui lòng chọn ngày sinh học viên.';
    } else if (dateOfBirth > todayIso) {
      errors.dateOfBirth = 'Ngày sinh không được lớn hơn ngày hiện tại.';
    } else if (computedAge === null || computedAge < 3 || computedAge > 90) {
      errors.dateOfBirth = 'Ngày sinh không hợp lệ (học viên từ 3 đến 90 tuổi).';
    }
    const trimmedPhone = phone.trim();
    if (!trimmedPhone) {
      errors.phone = 'Vui lòng nhập số điện thoại liên hệ.';
    } else if (!PHONE_REGEX.test(trimmedPhone)) {
      errors.phone = 'Số điện thoại không hợp lệ (8–20 ký tự số).';
    }

    if (needsGuardian) {
      if (!guardianName.trim()) {
        errors.guardianName =
          'Vui lòng nhập họ tên phụ huynh hoặc người giám hộ.';
      }
      const trimmedGuardianPhone = guardianPhone.trim();
      if (!trimmedGuardianPhone) {
        errors.guardianPhone = 'Vui lòng nhập số điện thoại phụ huynh.';
      } else if (!PHONE_REGEX.test(trimmedGuardianPhone)) {
        errors.guardianPhone =
          'Số điện thoại phụ huynh không hợp lệ (8–20 ký tự số).';
      }
      if (!guardianConsentConfirmed) {
        errors.guardianConsentConfirmed = `Học viên dưới ${minAge} tuổi cần xác nhận đồng ý của phụ huynh / người giám hộ.`;
      }
    }

    return errors;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await submitPublicRegistration({
        branchId,
        registrationType,
        fullName: fullName.trim(),
        dateOfBirth,
        gender,
        phone: phone.trim(),
        ...(needsGuardian
          ? {
              guardianName: guardianName.trim(),
              guardianPhone: guardianPhone.trim(),
              guardianConsentConfirmed,
            }
          : guardianName.trim() || guardianPhone.trim()
            ? {
                ...(guardianName.trim()
                  ? { guardianName: guardianName.trim() }
                  : {}),
                ...(guardianPhone.trim()
                  ? { guardianPhone: guardianPhone.trim() }
                  : {}),
              }
            : {}),
        ...(desiredClassId ? { desiredClassId } : {}),
        ...(healthNote.trim() ? { healthNote: healthNote.trim() } : {}),
      });
      setResult(response);
    } catch (err) {
      setSubmitError(
        formatApiError(
          err,
          'Không thể gửi đơn đăng ký lúc này. Vui lòng kiểm tra thông tin và thử lại.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetNewRegistration() {
    setResult(null);
    setSubmitError(null);
    setFieldErrors({});
    setFullName('');
    setDateOfBirth('');
    setPhone('');
    setGuardianName('');
    setGuardianPhone('');
    setGuardianConsentConfirmed(false);
    setDesiredClassId('');
    setHealthNote('');
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Cột trái: Form đăng ký trực tuyến */}
      <section
        id="dang-ky-truc-tuyen"
        aria-label="Đăng ký tập thử và nhập học trực tuyến"
        className="rounded-lg border border-slate-200 bg-white lg:col-span-7"
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Đăng ký tập thử &amp; Nhập học trực tuyến
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Điền thông tin học viên để Chủ CLB liên hệ xếp lớp phù hợp theo độ tuổi và
            trình độ.
          </p>
        </div>

        <div className="p-5">
          {loadingCatalog ? (
            <div className="space-y-3 py-4">
              <div className="h-10 animate-pulse rounded-md bg-slate-100" />
              <div className="h-10 animate-pulse rounded-md bg-slate-100" />
              <div className="h-10 animate-pulse rounded-md bg-slate-100" />
              <p className="text-center text-xs text-slate-500">
                Đang tải danh sách cơ sở và lớp học...
              </p>
            </div>
          ) : catalogError ? (
            <div
              role="alert"
              className="space-y-3 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <p>{catalogError}</p>
              <button
                type="button"
                onClick={() => void loadCatalog()}
                className="min-h-[40px] rounded-md border border-red-300 bg-white px-4 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
              >
                Thử tải lại
              </button>
            </div>
          ) : result ? (
            <div
              role="status"
              className="space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-5"
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white"
                >
                  ✓
                </span>
                <div>
                  <h3 className="text-base font-semibold text-emerald-950">
                    Đăng ký thành công!
                  </h3>
                  <p className="mt-1 text-sm text-emerald-900">{result.message}</p>
                </div>
              </div>

              <dl className="grid gap-3 rounded-md border border-emerald-200 bg-white p-4 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Mã hồ sơ học viên</dt>
                  <dd className="mt-1 font-mono text-base font-bold text-[#0F2942]">
                    {result.studentCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Họ tên học viên</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {result.fullName}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Trạng thái</dt>
                  <dd className="mt-1 font-medium text-emerald-800">
                    {REGISTRATION_STATUS_LABELS[result.status] || result.status}
                  </dd>
                </div>
              </dl>

              <p className="text-xs text-emerald-900">
                Vui lòng lưu lại mã hồ sơ để tiện đối chiếu khi đến võ đường tập buổi
                đầu tiên.
              </p>

              <button
                type="button"
                onClick={handleResetNewRegistration}
                className="min-h-[44px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
              >
                Đăng ký thêm hồ sơ khác
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {/* Chọn loại hình đăng ký */}
              <fieldset>
                <legend className="text-xs font-semibold text-slate-700">
                  Hình thức đăng ký *
                </legend>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={registrationType === 'trial'}
                    onClick={() => setRegistrationType('trial')}
                    className={`min-h-[44px] rounded-md border px-3 py-2 text-sm font-medium transition ${
                      registrationType === 'trial'
                        ? 'border-[#0F2942] bg-[#0F2942] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {registrationType === 'trial' ? '✓ ' : ''}Đăng ký tập thử
                  </button>
                  <button
                    type="button"
                    aria-pressed={registrationType === 'enroll'}
                    onClick={() => setRegistrationType('enroll')}
                    className={`min-h-[44px] rounded-md border px-3 py-2 text-sm font-medium transition ${
                      registrationType === 'enroll'
                        ? 'border-[#0F2942] bg-[#0F2942] text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {registrationType === 'enroll' ? '✓ ' : ''}Đăng ký nhập học
                  </button>
                </div>
              </fieldset>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {submitError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pub-branch"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Cơ sở tập luyện *
                  </label>
                  <select
                    id="pub-branch"
                    value={branchId}
                    onChange={(e) => handleBranchChange(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="">-- Chọn cơ sở --</option>
                    {catalog?.branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.branchId && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.branchId}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="pub-class"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Lớp mong muốn (tùy chọn)
                  </label>
                  <select
                    id="pub-class"
                    value={desiredClassId}
                    onChange={(e) => setDesiredClassId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="">Nhờ Chủ CLB tư vấn xếp lớp</option>
                    {branchClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name}
                        {cls.targetGroup ? ` (${cls.targetGroup})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pub-fullname"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Họ và tên học viên *
                  </label>
                  <input
                    id="pub-fullname"
                    type="text"
                    maxLength={150}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                    }}
                    placeholder="VD: Nguyễn Minh Anh"
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                  {fieldErrors.fullName && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="pub-dob"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Ngày sinh *{' '}
                    {computedAge !== null ? `(${computedAge} tuổi)` : ''}
                  </label>
                  <input
                    id="pub-dob"
                    type="date"
                    min="1935-01-01"
                    max={todayIso}
                    value={dateOfBirth}
                    onChange={(e) => {
                      setDateOfBirth(e.target.value);
                      setFieldErrors((prev) => ({
                        ...prev,
                        dateOfBirth: undefined,
                      }));
                    }}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                  {fieldErrors.dateOfBirth && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.dateOfBirth}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="pub-gender"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Giới tính *
                  </label>
                  <select
                    id="pub-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as Gender)}
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  >
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                    <option value="other">Khác</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pub-phone"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Số điện thoại liên hệ *
                  </label>
                  <input
                    id="pub-phone"
                    type="tel"
                    maxLength={20}
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                    }}
                    placeholder="0901234567"
                    className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.phone}
                    </p>
                  )}
                </div>
              </div>

              {/* Khối phụ huynh bắt buộc khi học viên < tuổi tự chủ */}
              {needsGuardian && (
                <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-4">
                  <div>
                    <p className="text-xs font-semibold text-amber-950">
                      Thông tin phụ huynh / người giám hộ (Bắt buộc cho học viên dưới{' '}
                      {minAge} tuổi)
                    </p>
                    <p className="mt-0.5 text-xs text-amber-900">
                      CLB sẽ liên hệ phụ huynh để xác nhận lịch tập và bảo vệ thông tin
                      trẻ em.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="pub-guardian-name"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Họ tên phụ huynh *
                      </label>
                      <input
                        id="pub-guardian-name"
                        type="text"
                        maxLength={150}
                        value={guardianName}
                        onChange={(e) => {
                          setGuardianName(e.target.value);
                          setFieldErrors((prev) => ({
                            ...prev,
                            guardianName: undefined,
                          }));
                        }}
                        placeholder="VD: Nguyễn Văn Hùng"
                        className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                      />
                      {fieldErrors.guardianName && (
                        <p className="mt-1 text-xs text-red-600">
                          {fieldErrors.guardianName}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="pub-guardian-phone"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Số điện thoại phụ huynh *
                      </label>
                      <input
                        id="pub-guardian-phone"
                        type="tel"
                        maxLength={20}
                        value={guardianPhone}
                        onChange={(e) => {
                          setGuardianPhone(e.target.value);
                          setFieldErrors((prev) => ({
                            ...prev,
                            guardianPhone: undefined,
                          }));
                        }}
                        placeholder="0912345678"
                        className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
                      />
                      {fieldErrors.guardianPhone && (
                        <p className="mt-1 text-xs text-red-600">
                          {fieldErrors.guardianPhone}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-5 text-slate-800">
                      <input
                        type="checkbox"
                        checked={guardianConsentConfirmed}
                        onChange={(e) => {
                          setGuardianConsentConfirmed(e.target.checked);
                          setFieldErrors((prev) => ({
                            ...prev,
                            guardianConsentConfirmed: undefined,
                          }));
                        }}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300"
                      />
                      <span>
                        <strong className="text-amber-950">
                          Tôi là phụ huynh / người giám hộ hợp pháp
                        </strong>{' '}
                        và đồng ý cho học viên tham gia tập luyện Taekwondo cũng như
                        cho phép CLB lưu trữ hồ sơ phục vụ việc học tập.
                      </span>
                    </label>
                    {fieldErrors.guardianConsentConfirmed && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.guardianConsentConfirmed}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="pub-health"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Ghi chú sức khỏe hoặc yêu cầu riêng (tùy chọn)
                </label>
                <input
                  id="pub-health"
                  type="text"
                  maxLength={300}
                  value={healthNote}
                  onChange={(e) => setHealthNote(e.target.value)}
                  placeholder="VD: Dị ứng, tiền sử chấn thương hoặc khung giờ thuận tiện..."
                  className="mt-1 min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-md bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#163A5C] disabled:opacity-60"
              >
                {submitting
                  ? 'Đang gửi đăng ký...'
                  : registrationType === 'trial'
                    ? 'Gửi đăng ký tập thử'
                    : 'Gửi hồ sơ nhập học'}
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Cột phải: Lớp đang mở & Bảng học phí tham khảo */}
      <aside className="space-y-4 lg:col-span-5">
        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Lịch lớp đang chiêu sinh
            </h2>
          </div>
          {loadingCatalog ? (
            <p className="p-5 text-xs text-slate-500">Đang tải lịch lớp...</p>
          ) : branchClasses.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              Hiện chưa có lịch lớp công khai cho cơ sở đã chọn.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 px-5 text-sm">
              {branchClasses.map((cls) => (
                <li key={cls.id} className="py-3">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                      style={{ backgroundColor: cls.colorHex }}
                    />
                    <span className="font-semibold text-slate-900">{cls.name}</span>
                  </div>
                  {cls.targetGroup && (
                    <p className="mt-0.5 text-xs text-slate-500">
                      Đối tượng: {cls.targetGroup}
                    </p>
                  )}
                  <p className="mt-1 text-xs tabular-nums text-slate-600">
                    {cls.schedules.length === 0
                      ? 'Lịch tập linh hoạt theo sắp xếp của CLB'
                      : cls.schedules
                          .map(
                            (sc) =>
                              `${formatDayOfWeekVn(sc.dayOfWeek)} (${sc.startTime}–${sc.endTime}${sc.roomName ? `, ${sc.roomName}` : ''})`,
                          )
                          .join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900">
              Học phí tham khảo
            </h2>
          </div>
          {loadingCatalog ? (
            <p className="p-5 text-xs text-slate-500">Đang tải bảng học phí...</p>
          ) : branchPlans.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">
              Liên hệ trực tiếp Chủ CLB để nhận biểu phí chi tiết tại cơ sở này.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 px-5 text-sm">
              {branchPlans.map((plan) => (
                <li
                  key={plan.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">{plan.name}</p>
                    <p className="text-xs text-slate-500">
                      {BILLING_CYCLE_LABELS[plan.billingCycle] || plan.billingCycle}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-[#0F2942]">
                    {formatVnd(Number(plan.priceVnd))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
