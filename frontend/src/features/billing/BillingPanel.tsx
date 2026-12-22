'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { formatDateTimeVn, formatDateVn, formatVnd } from '@/shared/utils/format';
import {
  BranchOption,
  fetchStudentCatalog,
  fetchStudents,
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
  voidInvoice,
} from './api';
import {
  BILLING_CYCLE_LABELS,
  BillingCycle,
  escapeCsvCell,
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

const STATUS_BADGE_STYLES: Record<InvoiceStatus, string> = {
  paid: 'bg-emerald-100 text-emerald-800',
  partial: 'bg-amber-100 text-amber-800',
  unpaid: 'bg-slate-100 text-slate-700',
  overdue: 'bg-red-100 text-red-800',
  void: 'bg-slate-200 text-slate-500',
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

  // Payment inline form state
  const [payingInvoice, setPayingInvoice] = useState<InvoiceItem | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');

  // Create manual invoice form state
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [invStudentId, setInvStudentId] = useState('');
  const [invType, setInvType] = useState<InvoiceType>('recurring');
  const [invSubtotal, setInvSubtotal] = useState('500000');
  const [invDiscount, setInvDiscount] = useState('0');
  const [invDueDate, setInvDueDate] = useState(() =>
    getDefaultDueDateForMonthString(getCurrentVnMonthString()),
  );

  // Create tuition plan form state
  const [planBranchId, setPlanBranchId] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planCycle, setPlanCycle] = useState<BillingCycle>('monthly');
  const [planPrice, setPlanPrice] = useState('500000');

  // Assign subscription form state
  const [subStudentId, setSubStudentId] = useState('');
  const [subPlanId, setSubPlanId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [catalogRes, studentsRes, plansRes, subsRes, summaryRes] =
        await Promise.all([
          fetchStudentCatalog(),
          fetchStudents(),
          fetchTuitionPlans(branchId || undefined),
          fetchSubscriptions(branchId || undefined),
          fetchMonthlyAccounting(month, branchId || undefined),
        ]);
      setBranches(catalogRes.branches);
      setStudents(studentsRes.items);
      setPlans(plansRes.items);
      setSubscriptions(subsRes.items);
      setSummary(summaryRes);

      if (!planBranchId && catalogRes.branches[0]) {
        setPlanBranchId(catalogRes.branches[0].id);
      }
      if (!subPlanId && plansRes.items[0]) {
        setSubPlanId(plansRes.items[0].id);
      }
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải dữ liệu học phí và kế toán tháng.'));
    } finally {
      setLoading(false);
    }
  }, [month, branchId, planBranchId, subPlanId]);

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

  async function handleCreateInvoice(e: FormEvent) {
    e.preventDefault();
    if (!invStudentId) {
      setError('Vui lòng chọn võ sinh để lập hóa đơn.');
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
        subtotalVnd: Number(invSubtotal),
        discountVnd: Number(invDiscount) || 0,
        dueDate: invDueDate,
      });
      setNotice(`Đã tạo hóa đơn mới cho kỳ tháng ${month}.`);
      setShowInvoiceForm(false);
      setInvStudentId('');
      setInvDiscount('0');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo hóa đơn.'));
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
      setError(formatApiError(err, 'Không thể ghi nhận thanh toán.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleVoidInvoice(inv: InvoiceItem) {
    if (
      !window.confirm(
        `Xác nhận hủy hóa đơn ${inv.invoiceCode} của võ sinh ${inv.student.fullName}?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await voidInvoice(inv.id);
      setNotice(res.message);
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
      setError('Vui lòng chọn chi nhánh cho gói học.');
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
        priceVnd: Number(planPrice),
      });
      setNotice('Đã tạo gói học mới thành công.');
      setPlanCode('');
      setPlanName('');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo gói học mới.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignSubscription(e: FormEvent) {
    e.preventDefault();
    if (!subStudentId || !subPlanId) {
      setError('Vui lòng chọn đầy đủ võ sinh và gói học.');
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
      setNotice('Đã gán gói học phí cho võ sinh.');
      setSubStudentId('');
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Không thể gán gói học phí.'));
    } finally {
      setBusy(false);
    }
  }

  function handleExportCsv() {
    if (!summary) return;
    const headers = [
      'Mã hóa đơn',
      'Kỳ tháng',
      'Mã võ sinh',
      'Họ tên võ sinh',
      'Chi nhánh',
      'Loại hóa đơn',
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
    link.download = `ke-toan-khoan-thu-${summary.month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const activeStudents = students.filter((s) => s.status !== 'archived');

  return (
    <div className="space-y-6">
      {/* Header & Month Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Học phí & Kế toán khoản thu theo tháng
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Tích hợp trực tiếp cho Chủ CLB — tự động tổng hợp phải thu, thực thu
            và công nợ tháng mà không cần tài khoản Kế toán riêng.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-medium text-slate-700">
            Kỳ tháng
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="mt-1 block min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs font-medium text-slate-700">
            Chi nhánh
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="mt-1 block min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900"
            >
              <option value="">Toàn CLB</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateMonthly}
            className="min-h-[40px] rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            Phát hành hóa đơn tháng {month}
          </button>
          <button
            type="button"
            disabled={!summary || summary.invoices.length === 0}
            onClick={handleExportCsv}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Xuất CSV tháng
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* 4 Monthly Accounting KPI Cards */}
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-medium text-slate-500">
              Tổng phải thu tháng {summary.month}
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {formatVnd(Number(summary.periodSummary.totalBilledVnd))}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {summary.periodSummary.invoiceCounts.total} hóa đơn · Miễn giảm:{' '}
              {formatVnd(Number(summary.periodSummary.totalDiscountVnd))}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-xs font-medium text-emerald-700">
              Đã thu kỳ tháng {summary.month}
            </p>
            <p className="mt-1 text-xl font-bold text-emerald-900">
              {formatVnd(Number(summary.periodSummary.collectedForPeriodVnd))}
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Hoàn thành: {summary.periodSummary.collectionRatePercent}% (
              {summary.periodSummary.invoiceCounts.paid} đủ /{' '}
              {summary.periodSummary.invoiceCounts.partial} một phần)
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-medium text-amber-800">
              Công nợ còn lại tháng {summary.month}
            </p>
            <p className="mt-1 text-xl font-bold text-amber-950">
              {formatVnd(Number(summary.periodSummary.outstandingVnd))}
            </p>
            <p className="mt-1 text-xs text-amber-900">
              {summary.periodSummary.invoiceCounts.unpaid} chưa đóng ·{' '}
              {summary.periodSummary.invoiceCounts.overdue} quá hạn
            </p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-medium text-blue-800">
              Thực thu dòng tiền trong tháng
            </p>
            <p className="mt-1 text-xl font-bold text-blue-950">
              {formatVnd(Number(summary.cashFlowSummary.totalCollectedVnd))}
            </p>
            <p className="mt-1 text-xs text-blue-900">
              TM: {formatVnd(Number(summary.cashFlowSummary.byMethod.cashVnd))} ·
              CK:{' '}
              {formatVnd(
                Number(summary.cashFlowSummary.byMethod.bankTransferVnd),
              )}
            </p>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('invoices')}
          className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
            subTab === 'invoices'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Hóa đơn & Thu học phí ({summary?.invoices.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('plans')}
          className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
            subTab === 'plans'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Gói học & Gán gói ({plans.length} gói · {subscriptions.length} võ sinh)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('cashflow')}
          className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold ${
            subTab === 'cashflow'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          Sổ quỹ thu tiền tháng ({summary?.payments.length ?? 0})
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-600">Đang tải dữ liệu kế toán tháng...</p>
      ) : (
        <>
          {/* TAB 1: Invoices & Record Payment */}
          {subTab === 'invoices' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800">
                  Danh sách hóa đơn kỳ {month}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInvoiceForm((v) => !v)}
                  className="min-h-[38px] rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  {showInvoiceForm ? 'Đóng form' : '+ Lập hóa đơn lẻ'}
                </button>
              </div>

              {showInvoiceForm && (
                <form
                  onSubmit={handleCreateInvoice}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3"
                >
                  <label className="text-xs font-medium text-slate-700">
                    Võ sinh *
                    <select
                      required
                      value={invStudentId}
                      onChange={(e) => setInvStudentId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Chọn võ sinh --</option>
                      {activeStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.studentCode} — {s.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Loại hóa đơn
                    <select
                      value={invType}
                      onChange={(e) => setInvType(e.target.value as InvoiceType)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="recurring">Học phí định kỳ</option>
                      <option value="one_off">Khoản thu một lần (thi đai/võ phục)</option>
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Hạn thanh toán *
                    <input
                      type="date"
                      required
                      value={invDueDate}
                      onChange={(e) => setInvDueDate(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Số tiền gốc (VND) *
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      required
                      value={invSubtotal}
                      onChange={(e) => setInvSubtotal(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Miễn giảm (VND)
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={invDiscount}
                      onChange={(e) => setInvDiscount(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[40px] w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      Tạo hóa đơn
                    </button>
                  </div>
                </form>
              )}

              {payingInvoice && (
                <form
                  onSubmit={handleRecordPayment}
                  className="rounded-xl border border-emerald-300 bg-emerald-50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-emerald-950">
                      Ghi nhận thu tiền — {payingInvoice.invoiceCode} (
                      {payingInvoice.student.fullName}) · Còn nợ:{' '}
                      {formatVnd(Number(payingInvoice.remainingAmountVnd))}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPayingInvoice(null)}
                      className="text-xs font-medium text-slate-600 underline"
                    >
                      Hủy thao tác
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
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Phương thức *
                      <select
                        value={payMethod}
                        onChange={(e) =>
                          setPayMethod(e.target.value as PaymentMethod)
                        }
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="cash">Tiền mặt</option>
                        <option value="bank_transfer">Chuyển khoản</option>
                      </select>
                    </label>
                    <label className="text-xs font-medium text-slate-700">
                      Mã tham chiếu / Phiếu thu
                      <input
                        type="text"
                        placeholder="VD: CK-1222-01"
                        value={payRef}
                        onChange={(e) => setPayRef(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </label>
                    <div className="flex items-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[40px] w-full rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Xác nhận thu tiền
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {!summary || summary.invoices.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                  Chưa có hóa đơn nào cho tháng {month}. Hãy gán gói học cho võ
                  sinh và bấm <strong>Phát hành hóa đơn tháng</strong> hoặc{' '}
                  <strong>Lập hóa đơn lẻ</strong>.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-slate-500">
                        <th className="py-2 pr-3">Mã HĐ</th>
                        <th className="py-2 pr-3">Võ sinh</th>
                        <th className="py-2 pr-3">Loại</th>
                        <th className="py-2 pr-3 text-right">Phải thu</th>
                        <th className="py-2 pr-3 text-right">Đã thu</th>
                        <th className="py-2 pr-3 text-right">Còn nợ</th>
                        <th className="py-2 pr-3">Trạng thái</th>
                        <th className="py-2 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.invoices.map((inv) => {
                        const remaining = Number(inv.remainingAmountVnd);
                        const paid = Number(inv.paidAmountVnd);
                        return (
                          <tr key={inv.id}>
                            <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-slate-800">
                              {inv.invoiceCode}
                              <div className="font-sans text-[11px] font-normal text-slate-500">
                                Hạn: {formatDateVn(inv.dueDate)}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-slate-900">
                                {inv.student.fullName}
                              </div>
                              <div className="text-xs text-slate-500">
                                {inv.student.studentCode}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-slate-600">
                              {INVOICE_TYPE_LABELS[inv.invoiceType]}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-medium text-slate-900">
                              {formatVnd(Number(inv.finalAmountVnd))}
                            </td>
                            <td className="py-2.5 pr-3 text-right text-emerald-700">
                              {formatVnd(paid)}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold text-amber-800">
                              {formatVnd(remaining)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE_STYLES[inv.status]}`}
                              >
                                {INVOICE_STATUS_LABELS[inv.status]}
                              </span>
                            </td>
                            <td className="py-2.5 text-right">
                              <div className="inline-flex gap-1.5">
                                {remaining > 0 && inv.status !== 'void' && (
                                  <button
                                    type="button"
                                    onClick={() => openPaymentForm(inv)}
                                    className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Thu tiền
                                  </button>
                                )}
                                {paid === 0 && inv.status !== 'void' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleVoidInvoice(inv)}
                                    className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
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

          {/* TAB 2: Tuition Plans & Subscriptions */}
          {subTab === 'plans' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Danh mục Gói học phí
                </h3>
                <form
                  onSubmit={handleCreatePlan}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2"
                >
                  <label className="text-xs font-medium text-slate-700">
                    Chi nhánh *
                    <select
                      required
                      value={planBranchId}
                      onChange={(e) => setPlanBranchId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                      placeholder="VD: MONTHLY_2S"
                      value={planCode}
                      onChange={(e) => setPlanCode(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                    Tên gói học *
                    <input
                      type="text"
                      required
                      placeholder="VD: Gói Tháng 2 buổi/tuần"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Chu kỳ
                    <select
                      value={planCycle}
                      onChange={(e) =>
                        setPlanCycle(e.target.value as BillingCycle)
                      }
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {Object.entries(BILLING_CYCLE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Đơn giá (VND) *
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      required
                      value={planPrice}
                      onChange={(e) => setPlanPrice(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[40px] w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      Thêm gói học
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {p.name}{' '}
                          <span className="font-mono text-xs font-normal text-slate-500">
                            ({p.code})
                          </span>
                        </p>
                        <p className="text-xs text-slate-600">
                          {BILLING_CYCLE_LABELS[p.billingCycle]} ·{' '}
                          {p.branch?.name || 'Toàn CLB'}
                        </p>
                      </div>
                      <p className="text-sm font-bold text-blue-800">
                        {formatVnd(Number(p.priceVnd))}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Gán gói học cho Võ sinh (phục vụ sinh hóa đơn tháng tự động)
                </h3>
                <form
                  onSubmit={handleAssignSubscription}
                  className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                >
                  <label className="text-xs font-medium text-slate-700">
                    Chọn võ sinh *
                    <select
                      required
                      value={subStudentId}
                      onChange={(e) => setSubStudentId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">-- Chọn võ sinh --</option>
                      {activeStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.studentCode} — {s.fullName} ({s.status})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Chọn gói học áp dụng *
                    <select
                      required
                      value={subPlanId}
                      onChange={(e) => setSubPlanId(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
                    className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    Lưu gói học cho võ sinh
                  </button>
                </form>

                {subscriptions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Chưa có võ sinh nào được gán gói học định kỳ.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                    {subscriptions.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between p-3 text-sm"
                      >
                        <div>
                          <p className="font-medium text-slate-900">
                            {sub.student.fullName}{' '}
                            <span className="text-xs text-slate-500">
                              ({sub.student.studentCode})
                            </span>
                          </p>
                          <p className="text-xs text-slate-600">
                            {sub.tuitionPlan.name}
                          </p>
                        </div>
                        <span className="font-semibold text-slate-800">
                          {formatVnd(Number(sub.tuitionPlan.priceVnd))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Monthly Cashflow / Payment Ledger */}
          {subTab === 'cashflow' && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Sổ quỹ các giao dịch thu tiền phát sinh trong tháng {month}
              </h3>
              {!summary || summary.payments.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                  Chưa có giao dịch thu tiền nào phát sinh trong tháng {month}.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs uppercase text-slate-500">
                        <th className="py-2 pr-3">Thời gian thu</th>
                        <th className="py-2 pr-3">Mã HĐ (Kỳ)</th>
                        <th className="py-2 pr-3">Võ sinh</th>
                        <th className="py-2 pr-3">Phương thức</th>
                        <th className="py-2 pr-3">Mã tham chiếu</th>
                        <th className="py-2 text-right">Số tiền thực thu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 text-xs text-slate-600">
                            {formatDateTimeVn(p.paidAt)}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-800">
                            {p.invoice?.invoiceCode || '—'} (
                            {p.invoice?.billingPeriod || '—'})
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">
                            {p.invoice?.student.fullName || '—'}
                          </td>
                          <td className="py-2.5 pr-3 text-xs text-slate-700">
                            {PAYMENT_METHOD_LABELS[p.method] || p.method}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-slate-500">
                            {p.providerTxId || '—'}
                          </td>
                          <td className="py-2.5 text-right font-semibold text-emerald-700">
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
  );
}
