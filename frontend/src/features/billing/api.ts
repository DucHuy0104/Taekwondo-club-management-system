import { apiFetch } from '@/shared/api/client';
import {
  BillingCycle,
  InvoiceStatus,
  InvoiceType,
  PaymentMethod,
} from './billing-utils';

export interface TuitionPlanItem {
  id: string;
  branchId: string;
  code: string;
  name: string;
  billingCycle: BillingCycle;
  priceVnd: string;
  isActive: boolean;
  branch?: { id: string; code: string; name: string } | null;
}

export interface StudentSubscriptionItem {
  id: string;
  studentId: string;
  tuitionPlanId: string;
  startDate: string;
  endDate: string | null;
  status: string;
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
    branchId: string;
  };
  tuitionPlan: {
    id: string;
    code: string;
    name: string;
    billingCycle: BillingCycle;
    priceVnd: string;
  };
}

export interface PaymentRecordItem {
  id: string;
  amountVnd: string;
  method: PaymentMethod;
  providerTxId: string | null;
  paidAt: string;
  invoice?: {
    id: string;
    invoiceCode: string;
    billingPeriod: string | null;
    branch?: { id: string; code: string; name: string } | null;
    student: { id: string; studentCode: string; fullName: string };
  };
  recordedBy?: { id: string; fullName: string } | null;
}

export interface InvoiceItem {
  id: string;
  invoiceCode: string;
  branchId: string;
  studentId: string;
  invoiceType: InvoiceType;
  billingPeriod: string | null;
  note: string | null;
  subtotalVnd: string;
  discountVnd: string;
  finalAmountVnd: string;
  paidAmountVnd: string;
  remainingAmountVnd: string;
  dueDate: string;
  status: InvoiceStatus;
  createdAt: string;
  branch?: { id: string; code: string; name: string } | null;
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
  };
  payments: PaymentRecordItem[];
}

export interface MethodBreakdown {
  cashVnd: string;
  bankTransferVnd: string;
  vnpayQrVnd: string;
  momoVnd: string;
}

export interface MonthlyAccountingSummary {
  month: string;
  branchId: string | null;
  periodSummary: {
    totalSubtotalVnd: string;
    totalDiscountVnd: string;
    totalBilledVnd: string;
    collectedForPeriodVnd: string;
    outstandingVnd: string;
    collectionRatePercent: number;
    invoiceCounts: {
      total: number;
      paid: number;
      partial: number;
      unpaid: number;
      overdue: number;
    };
    byMethod: MethodBreakdown;
  };
  cashFlowSummary: {
    totalCollectedVnd: string;
    paymentCount: number;
    byMethod: MethodBreakdown;
  };
  invoices: InvoiceItem[];
  payments: PaymentRecordItem[];
}

export async function fetchTuitionPlans(branchId?: string) {
  const qs = new URLSearchParams();
  if (branchId) qs.set('branchId', branchId);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ items: TuitionPlanItem[] }>(`/billing/plans${query}`);
}

export async function createTuitionPlan(payload: {
  branchId: string;
  code: string;
  name: string;
  billingCycle: BillingCycle;
  priceVnd: number;
}) {
  return apiFetch<TuitionPlanItem>('/billing/plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateTuitionPlan(
  id: string,
  payload: {
    name?: string;
    priceVnd?: number;
    isActive?: boolean;
  },
) {
  return apiFetch<TuitionPlanItem>(
    `/billing/plans/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchInvoices(params?: {
  billingPeriod?: string;
  branchId?: string;
  status?: InvoiceStatus;
  studentId?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.billingPeriod) qs.set('billingPeriod', params.billingPeriod);
  if (params?.branchId) qs.set('branchId', params.branchId);
  if (params?.status) qs.set('status', params.status);
  if (params?.studentId) qs.set('studentId', params.studentId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ items: InvoiceItem[] }>(`/billing/invoices${suffix}`);
}

export async function fetchSubscriptions(branchId?: string) {
  const qs = new URLSearchParams();
  if (branchId) qs.set('branchId', branchId);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ items: StudentSubscriptionItem[] }>(
    `/billing/subscriptions${query}`,
  );
}

export async function assignSubscription(payload: {
  studentId: string;
  tuitionPlanId: string;
}) {
  return apiFetch<StudentSubscriptionItem>('/billing/subscriptions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMonthlyAccounting(month: string, branchId?: string) {
  const qs = new URLSearchParams({ month });
  if (branchId) qs.set('branchId', branchId);
  return apiFetch<MonthlyAccountingSummary>(
    `/billing/accounting/monthly?${qs.toString()}`,
  );
}

export async function generateMonthlyInvoices(payload: {
  billingPeriod: string;
  branchId?: string;
  dueDate?: string;
}) {
  return apiFetch<{
    billingPeriod: string;
    createdCount: number;
    skippedCount: number;
    totalCreatedAmountVnd: number;
    message: string;
  }>('/billing/invoices/generate-monthly', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function createInvoice(payload: {
  studentId: string;
  invoiceType: InvoiceType;
  billingPeriod: string;
  note?: string;
  subtotalVnd: number;
  discountVnd?: number;
  dueDate: string;
}) {
  return apiFetch<InvoiceItem>('/billing/invoices', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function recordPayment(
  invoiceId: string,
  payload: {
    amountVnd: number;
    method: PaymentMethod;
    providerTxId?: string;
  },
) {
  return apiFetch<{ message: string }>(`/billing/invoices/${invoiceId}/payments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function voidInvoice(invoiceId: string) {
  return apiFetch<{ message: string }>(`/billing/invoices/${invoiceId}/void`, {
    method: 'POST',
  });
}
