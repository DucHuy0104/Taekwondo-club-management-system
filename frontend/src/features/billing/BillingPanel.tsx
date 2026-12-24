'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ConfirmModal } from '@/shared/ui/ConfirmModal';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateTimeVn, formatDateVn, formatVnd } from '@/shared/utils/format';
import {
  BranchOption,
  fetchAllStudents,
  fetchStudentCatalog,
  StudentItem,
} from '../students/api';
import {
  assignSubscription,
  createInvoice,
  createTuitionPlan,
  fetchMonthlyAccounting,
  fetchSubscriptions,
  fetchTuitionPlans,
  generateMonthlyInvoices,
  InvoiceItem,
  MonthlyAccountingSummary,
  recordPayment,
  StudentSubscriptionItem,
  TuitionPlanItem,
  updateTuitionPlan,
  voidInvoice,
} from './api';
import {
  BILLING_CYCLE_LABELS,
  BillingCycle,
  calculateTuitionPlanTotal,
  escapeCsvCell,
  getBillingCycleMonths,
  getCurrentVnMonthString,
  getDefaultDueDateForMonthString,
  INVOICE_STATUS_LABELS,
  INVOICE_TYPE_LABELS,
  InvoiceStatus,
  InvoiceType,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
  validatePaymentAmount,
} from './billing-utils';

type SubTab = 'invoices' | 'plans' | 'cashflow';

const STATUS_DOT_STYLES: Record<InvoiceStatus, { dot: string; text: string }> = {
  paid: { dot: 'bg-emerald-600', text: 'text-emerald-700' },
  partial: { dot: 'bg-amber-500', text: 'text-amber-700' },
  unpaid: { dot: 'bg-slate-400', text: 'text-slate-700' },
  overdue: { dot: 'bg-red-600', text: 'text-red-700' },
  void: { dot: 'bg-slate-300', text: 'text-slate-400' },
};

const STUDENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ duyệt',
  trial: 'Tập thử',
  active: 'Đang học',
  on_hold: 'Bảo lưu',
  locked: 'Đang khóa',
  archived: 'Đã lưu trữ',
};

export function BillingPanel() {
  const [month, setMonth] = useState(getCurrentVnMonthString);
  const [branchId, setBranchId] = useState('');
  const [subTab, setSubTab] = useState<SubTab>('invoices');

  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [plans, setPlans] = useState<TuitionPlanItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<StudentSubscriptionItem[]>([]);
  const [summary, setSummary] = useState<MonthlyAccountingSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [payingInvoice, setPayingInvoice] = useState<InvoiceItem | null>(null);
  const [voidingInvoice, setVoidingInvoice] = useState<InvoiceItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');

  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [invStudentId, setInvStudentId] = useState('');
  const [invType, setInvType] = useState<InvoiceType>('recurring');
  const [invNote, setInvNote] = useState('');
  const [invSubtotal, setInvSubtotal] = useState('500000');
  const [invDiscount, setInvDiscount] = useState('0');
  const [invDueDate, setInvDueDate] = useState(() =>
    getDefaultDueDateForMonthString(getCurrentVnMonthString()),
  );

  const [planBranchId, setPlanBranchId] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planCycle, setPlanCycle] = useState<BillingCycle>('monthly');
  const [planMonthlyPrice, setPlanMonthlyPrice] = useState('500000');
  const [planDiscountPercent, setPlanDiscountPercent] = useState('0');

  const computedPlanPricing = calculateTuitionPlanTotal(
    Number(planMonthlyPrice) || 0,
    planCycle,
    Number(planDiscountPercent) || 0,
  );

  const [subStudentId, setSubStudentId] = useState('');
  const [subPlanId, setSubPlanId] = useState('');

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editPlanName, setEditPlanName] = useState('');
  const [editPlanPrice, setEditPlanPrice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogRes, studentsRes, plansRes, subsRes, summaryRes] =
        await Promise.all([
          fetchStudentCatalog(),
          fetchAllStudents(),
          fetchTuitionPlans(branchId || undefined),
          fetchSubscriptions(branchId || undefined),
          fetchMonthlyAccounting(month, branchId || undefined),
        ]);
      setBranches(catalogRes.branches);
      setStudents(studentsRes.items);
      setPlans(plansRes.items);
      setSubscriptions(subsRes.items);
      setSummary(summaryRes);

      if (catalogRes.branches[0]) {
        setPlanBranchId((prev) => prev || catalogRes.branches[0].id);
      }
      if (plansRes.items[0]) {
        setSubPlanId((prev) => prev || plansRes.items[0].id);
      }
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải dữ liệu thu học phí.'));
    } finally {
      setLoading(false);
    }
  }, [month, branchId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setInvDueDate(getDefaultDueDateForMonthString(month));
  }, [month]);

  async function handleGenerateMonthly() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await generateMonthlyInvoices({
        billingPeriod: month,
        branchId: branchId || undefined,
        dueDate: getDefaultDueDateForMonthString(month),
      });
      setNotice(res.message);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể phát hành hóa đơn tháng.'));
    } finally {
      setBusy(false);
    }
  }

  function startEditPlan(plan: TuitionPlanItem) {
    setEditingPlanId(plan.id);
    setEditPlanName(plan.name);
    setEditPlanPrice(String(Number(plan.priceVnd)));
    setError(null);
  }

  async function handleSavePlanEdit(planId: string) {
    if (busy) return;
    const trimmedName = editPlanName.trim();
    const numericPrice = Number(editPlanPrice);
    if (!trimmedName) {
      setError('Tên gói học không được để trống.');
      return;
    }
    if (!Number.isInteger(numericPrice) || numericPrice < 0) {
      setError('Giá gói học phải là số nguyên không âm.');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateTuitionPlan(planId, {
        name: trimmedName,
        priceVnd: numericPrice,
      });
      setNotice(`Đã cập nhật gói học "${trimmedName}".`);
      setEditingPlanId(null);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật gói học.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePlanActive(plan: TuitionPlanItem) {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const nextActive = !plan.isActive;
      await updateTuitionPlan(plan.id, { isActive: nextActive });
      setNotice(
        nextActive
          ? `Đã mở lại gói học "${plan.name}".`
          : `Đã tạm ngừng gói học "${plan.name}".`,
      );
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể thay đổi trạng thái gói học.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInvoice(e: FormEvent) {
    e.preventDefault();
    if (!invStudentId) {
      setError('Vui lòng chọn học viên.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createInvoice({
        studentId: invStudentId,
        invoiceType: invType,
        billingPeriod: month,
        note: invNote.trim() || undefined,
        subtotalVnd: Number(invSubtotal),
        discountVnd: Number(invDiscount) || 0,
        dueDate: invDueDate,
      });
      setNotice(`Đã lập hóa đơn kỳ ${month}.`);
      setShowInvoiceForm(false);
      setInvStudentId('');
      setInvNote('');
      setInvDiscount('0');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể lập hóa đơn.'));
    } finally {
      setBusy(false);
    }
  }

  function openPaymentForm(inv: InvoiceItem) {
    setPayingInvoice(inv);
    setPayAmount(String(Number(inv.remainingAmountVnd)));
    setPayMethod('cash');
    setPayRef('');
    setError(null);
  }

  async function handleRecordPayment(e: FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;
    const numericAmount = Number(payAmount);
    const remaining = Number(payingInvoice.remainingAmountVnd);
    const validationErr = validatePaymentAmount(numericAmount, remaining);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await recordPayment(payingInvoice.id, {
        amountVnd: numericAmount,
        method: payMethod,
        providerTxId: payRef.trim() || undefined,
      });
      setNotice(res.message);
      setPayingInvoice(null);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể ghi nhận thu tiền.'));
    } finally {
      setBusy(false);
    }
  }

  async function confirmVoidInvoice() {
    if (!voidingInvoice) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await voidInvoice(voidingInvoice.id);
      setNotice(res.message);
      setVoidingInvoice(null);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể hủy hóa đơn.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePlan(e: FormEvent) {
    e.preventDefault();
    if (!planBranchId) {
      setError('Vui lòng chọn chi nhánh.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await createTuitionPlan({
        branchId: planBranchId,
        code: planCode.trim().toUpperCase(),
        name: planName.trim(),
        billingCycle: planCycle,
        priceVnd: computedPlanPricing.finalPriceVnd,
      });
      setNotice('Đã tạo gói học mới.');
      setPlanCode('');
      setPlanName('');
      setPlanDiscountPercent('0');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo gói học.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignSubscription(e: FormEvent) {
    e.preventDefault();
    if (!subStudentId || !subPlanId) {
      setError('Vui lòng chọn học viên và gói học.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await assignSubscription({
        studentId: subStudentId,
        tuitionPlanId: subPlanId,
      });
      setNotice('Đã gán gói học cho học viên.');
      setSubStudentId('');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể gán gói học.'));
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    if (!summary) return;
    const headers = [
      'Mã hóa đơn',
      'Kỳ tháng',
      'Mã học viên',
      'Họ tên',
      'Chi nhánh',
      'Loại hóa đơn',
      'Diễn giải',
      'Học phí gốc (VND)',
      'Miễn giảm (VND)',
      'Phải thu (VND)',
      'Đã thu (VND)',
      'Còn nợ (VND)',
      'Trạng thái',
      'Hạn đóng',
    ];
    const rows = summary.invoices.map((inv) => [
      inv.invoiceCode,
      inv.billingPeriod || '',
      inv.student.studentCode,
      inv.student.fullName,
      inv.branch?.name || '',
      INVOICE_TYPE_LABELS[inv.invoiceType] || inv.invoiceType,
      inv.note || '',
      inv.subtotalVnd,
      inv.discountVnd,
      inv.finalAmountVnd,
      inv.paidAmountVnd,
      inv.remainingAmountVnd,
      INVOICE_STATUS_LABELS[inv.status] || inv.status,
      formatDateVn(inv.dueDate),
    ]);

    const csvLines = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `so-thu-hoc-phi-${summary.month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const activeStudents = students.filter((s) => s.status !== 'archived');

  return (
    <div className="space-y-4">
      {/* Flat Filter & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label htmlFor="billing-month" className="text-xs font-medium text-slate-600">
              Kỳ tháng
            </label>
            <input
              id="billing-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums text-slate-900"
            />
          </div>

          <select
            aria-label="Lọc theo chi nhánh"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="h-9 rounded-md border border-slate-300 bg-white px-2.5 text-sm text-slate-800"
          >
            <option value="">Tất cả cơ sở</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateMonthly}
            className="h-9 rounded-md bg-[#0F2942] px-3.5 text-xs font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
          >
            Phát hành hóa đơn tháng {month}
          </button>
          <button
            type="button"
            disabled={!summary || summary.invoices.length === 0}
            onClick={handleExportCsv}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Xuất CSV
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <ToastBanner
        message={notice}
        type="success"
        onDismiss={() => setNotice(null)}
      />

      {/* Flat 4-Column Accounting Ledger Strip */}
      {summary && (
        <div className="grid divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Tổng phải thu ({summary.month})
            </p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-slate-900">
              {formatVnd(Number(summary.periodSummary.totalBilledVnd))}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {summary.periodSummary.invoiceCounts.total} hóa đơn · Giảm{' '}
              {formatVnd(Number(summary.periodSummary.totalDiscountVnd))}
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Đã thu kỳ tháng</p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-emerald-700">
              {formatVnd(Number(summary.periodSummary.collectedForPeriodVnd))}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              Hoàn thành {summary.periodSummary.collectionRatePercent}% (
              {summary.periodSummary.invoiceCounts.paid} đủ /{' '}
              {summary.periodSummary.invoiceCounts.partial} một phần)
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">Còn phải thu</p>
            <p
              className={`mt-1.5 text-xl font-bold tabular-nums ${
                Number(summary.periodSummary.outstandingVnd) > 0
                  ? 'text-red-700'
                  : 'text-slate-900'
              }`}
            >
              {formatVnd(Number(summary.periodSummary.outstandingVnd))}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              {summary.periodSummary.invoiceCounts.unpaid} chưa đóng ·{' '}
              {summary.periodSummary.invoiceCounts.overdue} quá hạn
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs font-medium text-slate-500">
              Thực thu sổ quỹ tháng
            </p>
            <p className="mt-1.5 text-xl font-bold tabular-nums text-[#0F2942]">
              {formatVnd(Number(summary.cashFlowSummary.totalCollectedVnd))}
            </p>
            <p className="mt-1 text-xs tabular-nums text-slate-500">
              TM {formatVnd(Number(summary.cashFlowSummary.byMethod.cashVnd))} ·
              CK{' '}
              {formatVnd(
                Number(summary.cashFlowSummary.byMethod.bankTransferVnd),
              )}
            </p>
          </div>
        </div>
      )}

      {/* Main Flat Tabbed Ledger Container */}
      <div className="rounded-lg border border-slate-200 bg-white">
        {/* Underline Tabs */}
        <div className="flex flex-wrap items-center justify-between border-b border-slate-200 px-4">
          <div className="flex gap-5">
            <button
              type="button"
              onClick={() => setSubTab('invoices')}
              className={`border-b-2 py-3 text-sm font-medium transition ${
                subTab === 'invoices'
                  ? 'border-[#0F2942] text-[#0F2942]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Hóa đơn tháng ({summary?.invoices.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('plans')}
              className={`border-b-2 py-3 text-sm font-medium transition ${
                subTab === 'plans'
                  ? 'border-[#0F2942] text-[#0F2942]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Gói học & Áp dụng ({plans.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cashflow')}
              className={`border-b-2 py-3 text-sm font-medium transition ${
                subTab === 'cashflow'
                  ? 'border-[#0F2942] text-[#0F2942]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Sổ quỹ thu tiền ({summary?.payments.length ?? 0})
            </button>
          </div>

          {subTab === 'invoices' && (
            <button
              type="button"
              onClick={() => setShowInvoiceForm((v) => !v)}
              className="my-2 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {showInvoiceForm ? 'Đóng form' : '+ Lập hóa đơn lẻ'}
            </button>
          )}
        </div>

        {loading ? (
          <p className="p-4 text-sm text-slate-500">Đang tải...</p>
        ) : (
          <>
            {/* TAB 1: Invoices */}
            {subTab === 'invoices' && (
              <div>
                {showInvoiceForm && (
                  <form
                    onSubmit={handleCreateInvoice}
                    className="grid gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:grid-cols-3"
                  >
                    <label className="text-xs font-medium text-slate-700">
                      Học viên *
                      <select
                        required
                        value={invStudentId}
                        onChange={(e) => setInvStudentId(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        <option value="">-- Chọn học viên --</option>
                        {activeStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.studentCode} — {s.fullName}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Loại khoản thu
                      <select
                        value={invType}
                        onChange={(e) => setInvType(e.target.value as InvoiceType)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        <option value="recurring">Học phí định kỳ</option>
                        <option value="one_off">Khoản thu lẻ (thi đai / võ phục)</option>
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Hạn đóng *
                      <input
                        type="date"
                        required
                        value={invDueDate}
                        onChange={(e) => setInvDueDate(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700 sm:col-span-3">
                      Nội dung / Diễn giải (tùy chọn)
                      <input
                        type="text"
                        maxLength={255}
                        placeholder="VD: Võ phục Dobok size M, Phí thi lên đai vàng, Học phí tháng..."
                        value={invNote}
                        onChange={(e) => setInvNote(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Học phí gốc (VND) *
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        required
                        value={invSubtotal}
                        onChange={(e) => setInvSubtotal(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                      />
                      <span className="mt-1 block text-[11px] font-medium tabular-nums text-[#0F2942]">
                        {formatVnd(Number(invSubtotal) || 0)}
                      </span>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Miễn giảm (VND)
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={invDiscount}
                        onChange={(e) => setInvDiscount(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                      />
                      <span className="mt-1 block text-[11px] tabular-nums text-slate-500">
                        Phải thu:{' '}
                        {formatVnd(
                          Math.max(
                            0,
                            (Number(invSubtotal) || 0) -
                              (Number(invDiscount) || 0),
                          ),
                        )}
                      </span>
                    </label>
                    <div className="flex items-end pb-5">
                      <button
                        type="submit"
                        disabled={busy}
                        className="h-9 w-full rounded-md bg-[#0F2942] px-4 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                      >
                        Lưu hóa đơn
                      </button>
                    </div>
                  </form>
                )}

                {payingInvoice && (
                  <form
                    onSubmit={handleRecordPayment}
                    className="border-b border-slate-200 bg-[#EEF4F9] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F2942]">
                        Thu tiền — {payingInvoice.invoiceCode} ·{' '}
                        {payingInvoice.student.fullName} (Còn nợ:{' '}
                        <span className="tabular-nums">
                          {formatVnd(Number(payingInvoice.remainingAmountVnd))}
                        </span>
                        )
                      </p>
                      <button
                        type="button"
                        onClick={() => setPayingInvoice(null)}
                        className="text-xs font-medium text-slate-600 hover:underline"
                      >
                        Đóng
                      </button>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <label className="text-xs font-medium text-slate-700">
                        Số tiền thu (VND) *
                        <input
                          type="number"
                          min={1}
                          max={Number(payingInvoice.remainingAmountVnd)}
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                        />
                        <span className="mt-1 block text-[11px] font-semibold tabular-nums text-emerald-700">
                          {formatVnd(Number(payAmount) || 0)}
                        </span>
                      </label>
                      <label className="text-xs font-medium text-slate-700">
                        Hình thức *
                        <select
                          value={payMethod}
                          onChange={(e) =>
                            setPayMethod(e.target.value as PaymentMethod)
                          }
                          className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                        >
                          <option value="cash">Tiền mặt</option>
                          <option value="bank_transfer">Chuyển khoản</option>
                        </select>
                      </label>
                      <label className="text-xs font-medium text-slate-700">
                        Mã phiếu / Giao dịch
                        <input
                          type="text"
                          placeholder="VD: CK-2212-01"
                          value={payRef}
                          onChange={(e) => setPayRef(e.target.value)}
                          className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                        />
                      </label>
                      <div className="flex items-end pb-5">
                        <button
                          type="submit"
                          disabled={busy}
                          className="h-9 w-full rounded-md bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          Xác nhận đã thu
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {!summary || summary.invoices.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    Chưa có hóa đơn nào trong tháng {month}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50">
                        <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-2.5">Mã HĐ</th>
                          <th className="px-4 py-2.5">Học viên</th>
                          <th className="px-4 py-2.5">Loại</th>
                          <th className="px-4 py-2.5 text-right">Phải thu</th>
                          <th className="px-4 py-2.5 text-right">Đã thu</th>
                          <th className="px-4 py-2.5 text-right">Còn nợ</th>
                          <th className="px-4 py-2.5">Trạng thái</th>
                          <th className="px-4 py-2.5 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.invoices.map((inv) => {
                          const remaining = Number(inv.remainingAmountVnd);
                          const paid = Number(inv.paidAmountVnd);
                          const stStyle = STATUS_DOT_STYLES[inv.status];
                          return (
                            <tr key={inv.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-800">
                                {inv.invoiceCode}
                                <div className="font-sans text-[11px] font-normal tabular-nums text-slate-500">
                                  Hạn {formatDateVn(inv.dueDate)}
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <div className="font-medium text-slate-900">
                                  {inv.student.fullName}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {inv.student.studentCode}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-xs text-slate-600">
                                <div>{INVOICE_TYPE_LABELS[inv.invoiceType]}</div>
                                {inv.note && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {inv.note}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">
                                {formatVnd(Number(inv.finalAmountVnd))}
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">
                                {formatVnd(paid)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-semibold tabular-nums ${
                                  remaining > 0 ? 'text-red-700' : 'text-slate-400'
                                }`}
                              >
                                {formatVnd(remaining)}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${stStyle.text}`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${stStyle.dot}`}
                                  />
                                  {INVOICE_STATUS_LABELS[inv.status]}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="inline-flex gap-1.5">
                                  {remaining > 0 && inv.status !== 'void' && (
                                    <button
                                      type="button"
                                      onClick={() => openPaymentForm(inv)}
                                      className="rounded-md bg-[#0F2942] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#163A5C]"
                                    >
                                      Thu tiền
                                    </button>
                                  )}
                                  {paid === 0 && inv.status !== 'void' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setVoidingInvoice(inv)}
                                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                    >
                                      Hủy
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Plans & Subscriptions */}
            {subTab === 'plans' && (
              <div className="grid divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <div className="space-y-4 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Danh mục gói học
                  </h3>
                  <form
                    onSubmit={handleCreatePlan}
                    className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2"
                  >
                    <label className="text-xs font-medium text-slate-700">
                      Cơ sở *
                      <select
                        required
                        value={planBranchId}
                        onChange={(e) => setPlanBranchId(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Mã gói *
                      <input
                        type="text"
                        required
                        placeholder="VD: THANG_3B"
                        value={planCode}
                        onChange={(e) => setPlanCode(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                      Tên gói học *
                      <input
                        type="text"
                        required
                        placeholder="VD: Gói tháng 3 buổi/tuần"
                        value={planName}
                        onChange={(e) => setPlanName(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                      Chu kỳ thu phí
                      <select
                        value={planCycle}
                        onChange={(e) =>
                          setPlanCycle(e.target.value as BillingCycle)
                        }
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        {Object.entries(BILLING_CYCLE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Giá / tháng (VND) *
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        required
                        value={planMonthlyPrice}
                        onChange={(e) => setPlanMonthlyPrice(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Giảm giá (%)
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={planDiscountPercent}
                        onChange={(e) => setPlanDiscountPercent(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                      />
                    </label>
                    <div className="rounded-md border border-slate-200 bg-white px-3 py-2.5 text-xs sm:col-span-2">
                      <div className="flex items-center justify-between text-slate-600">
                        <span>
                          Tạm tính ({formatVnd(Number(planMonthlyPrice) || 0)} ×{' '}
                          {computedPlanPricing.months} tháng)
                        </span>
                        <span className="tabular-nums">
                          {formatVnd(computedPlanPricing.grossVnd)}
                        </span>
                      </div>
                      {computedPlanPricing.discountAmountVnd > 0 && (
                        <div className="mt-1 flex items-center justify-between text-emerald-700">
                          <span>
                            Giảm giá ({computedPlanPricing.discountPercent}%)
                          </span>
                          <span className="tabular-nums">
                            − {formatVnd(computedPlanPricing.discountAmountVnd)}
                          </span>
                        </div>
                      )}
                      <div className="mt-1.5 flex items-center justify-between border-t border-slate-100 pt-1.5 font-semibold text-[#0F2942]">
                        <span>Thành tiền trọn chu kỳ</span>
                        <span className="text-sm tabular-nums">
                          {formatVnd(computedPlanPricing.finalPriceVnd)}
                        </span>
                      </div>
                      {computedPlanPricing.months > 1 && (
                        <p className="mt-0.5 text-right text-[11px] tabular-nums text-slate-500">
                          Tương đương {formatVnd(computedPlanPricing.effectiveMonthlyVnd)}/tháng
                        </p>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="h-9 w-full rounded-md bg-[#0F2942] px-4 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                      >
                        Thêm gói học
                      </button>
                    </div>
                  </form>

                  <div className="divide-y divide-slate-100 border-t border-slate-200">
                    {plans.map((p) => {
                      const cycleMonths = getBillingCycleMonths(p.billingCycle);
                      const totalPrice = Number(p.priceVnd);
                      const isEditing = editingPlanId === p.id;
                      return (
                        <div key={p.id} className="py-3 text-sm">
                          {isEditing ? (
                            <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
                              <div className="grid gap-2 sm:grid-cols-2">
                                <label className="text-xs font-medium text-slate-700">
                                  Tên gói học *
                                  <input
                                    type="text"
                                    value={editPlanName}
                                    onChange={(e) =>
                                      setEditPlanName(e.target.value)
                                    }
                                    className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                                  />
                                </label>
                                <label className="text-xs font-medium text-slate-700">
                                  Giá trọn chu kỳ (VND) *
                                  <input
                                    type="number"
                                    min={0}
                                    step={1000}
                                    value={editPlanPrice}
                                    onChange={(e) =>
                                      setEditPlanPrice(e.target.value)
                                    }
                                    className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                                  />
                                </label>
                              </div>
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setEditingPlanId(null)}
                                  className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSavePlanEdit(p.id)}
                                  className="rounded-md bg-[#0F2942] px-3 py-1 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50"
                                >
                                  Lưu gói học
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="font-medium text-slate-900">
                                    {p.name}{' '}
                                    <span className="font-mono text-xs text-slate-500">
                                      ({p.code})
                                    </span>
                                  </p>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                                      p.isActive
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                        : 'border-slate-200 bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {p.isActive ? 'Đang áp dụng' : 'Tạm ngừng'}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {BILLING_CYCLE_LABELS[p.billingCycle]} ·{' '}
                                  {p.branch?.name || 'Toàn CLB'}
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="font-semibold tabular-nums text-slate-900">
                                  {formatVnd(totalPrice)}
                                </span>
                                {cycleMonths > 1 && (
                                  <p className="text-[11px] tabular-nums text-slate-500">
                                    ~{formatVnd(Math.round(totalPrice / cycleMonths))}
                                    /tháng
                                  </p>
                                )}
                                <div className="mt-1 flex justify-end gap-2.5 text-xs">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => startEditPlan(p)}
                                    className="font-medium text-[#0F2942] hover:underline disabled:opacity-50"
                                  >
                                    Sửa
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleTogglePlanActive(p)}
                                    className={`font-medium hover:underline disabled:opacity-50 ${
                                      p.isActive
                                        ? 'text-amber-700'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    {p.isActive ? 'Tạm ngừng' : 'Mở lại'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4 p-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Gán gói học cho học viên ({subscriptions.length})
                  </h3>
                  <form
                    onSubmit={handleAssignSubscription}
                    className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-3.5"
                  >
                    <label className="text-xs font-medium text-slate-700">
                      Học viên *
                      <select
                        required
                        value={subStudentId}
                        onChange={(e) => setSubStudentId(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        <option value="">-- Chọn học viên --</option>
                        {activeStudents.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.studentCode} — {s.fullName} (
                            {STUDENT_STATUS_LABELS[s.status] || s.status})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Gói học áp dụng *
                      <select
                        required
                        value={subPlanId}
                        onChange={(e) => setSubPlanId(e.target.value)}
                        className="mt-1 block h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-sm"
                      >
                        <option value="">-- Chọn gói học --</option>
                        {plans
                          .filter((p) => p.isActive)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — {formatVnd(Number(p.priceVnd))}
                            </option>
                          ))}
                      </select>
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-9 rounded-md bg-[#0F2942] px-4 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                    >
                      Lưu gói học
                    </button>
                  </form>

                  {subscriptions.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Chưa có học viên nào được gán gói học.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border-t border-slate-200">
                      {subscriptions.map((sub) => (
                        <div
                          key={sub.id}
                          className="flex items-center justify-between py-2.5 text-sm"
                        >
                          <div>
                            <p className="font-medium text-slate-900">
                              {sub.student.fullName}{' '}
                              <span className="text-xs text-slate-500">
                                ({sub.student.studentCode})
                              </span>
                            </p>
                            <p className="text-xs text-slate-500">
                              {sub.tuitionPlan.name}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums text-slate-900">
                            {formatVnd(Number(sub.tuitionPlan.priceVnd))}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Cashflow */}
            {subTab === 'cashflow' && (
              <div>
                {!summary || summary.payments.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    Chưa có giao dịch thu tiền trong tháng {month}.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50">
                        <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          <th className="px-4 py-2.5">Thời gian</th>
                          <th className="px-4 py-2.5">Mã HĐ</th>
                          <th className="px-4 py-2.5">Học viên</th>
                          <th className="px-4 py-2.5">Hình thức</th>
                          <th className="px-4 py-2.5">Mã tham chiếu</th>
                          <th className="px-4 py-2.5 text-right">Số tiền thu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {summary.payments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5 text-xs tabular-nums text-slate-600">
                              {formatDateTimeVn(p.paidAt)}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-800">
                              {p.invoice?.invoiceCode || '—'}
                            </td>
                            <td className="px-4 py-2.5 font-medium text-slate-900">
                              {p.invoice?.student.fullName || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-700">
                              {PAYMENT_METHOD_LABELS[p.method] || p.method}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                              {p.providerTxId || '—'}
                            </td>
                            <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-emerald-700">
                              {formatVnd(Number(p.amountVnd))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(voidingInvoice)}
        title="Hủy hóa đơn học phí"
        description={
          voidingInvoice
            ? `Xác nhận hủy hóa đơn ${voidingInvoice.invoiceCode} (${formatVnd(Number(voidingInvoice.finalAmountVnd))}) của ${voidingInvoice.student.fullName}?`
            : ''
        }
        confirmLabel="Xác nhận hủy"
        variant="danger"
        busy={busy}
        onConfirm={() => void confirmVoidInvoice()}
        onCancel={() => setVoidingInvoice(null)}
      />
    </div>
  );
}
