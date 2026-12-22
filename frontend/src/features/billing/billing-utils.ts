export type BillingCycle =
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'unlimited'
  | 'family';

export type InvoiceType = 'recurring' | 'one_off';

export type InvoiceStatus = 'unpaid' | 'partial' | 'paid' | 'overdue' | 'void';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'vnpay_qr' | 'momo';

export const BILLING_CYCLE_LABELS: Record<BillingCycle, string> = {
  monthly: 'Hằng tháng (×1)',
  quarterly: 'Theo quý (×3 tháng)',
  yearly: 'Theo năm (×12 tháng)',
  unlimited: 'Không giới hạn (×1)',
  family: 'Gói gia đình (×1)',
};

export function getBillingCycleMonths(cycle: BillingCycle): number {
  if (cycle === 'quarterly') return 3;
  if (cycle === 'yearly') return 12;
  return 1;
}

export function calculateTuitionPlanTotal(
  monthlyPriceVnd: number,
  cycle: BillingCycle,
  discountPercent = 0,
) {
  const months = getBillingCycleMonths(cycle);
  const safeMonthly = Number.isFinite(monthlyPriceVnd)
    ? Math.max(0, Math.round(monthlyPriceVnd))
    : 0;
  const safeDiscount = Number.isFinite(discountPercent)
    ? Math.min(100, Math.max(0, discountPercent))
    : 0;
  const grossVnd = safeMonthly * months;
  const discountAmountVnd = Math.round((grossVnd * safeDiscount) / 100);
  const finalPriceVnd = Math.max(0, grossVnd - discountAmountVnd);
  const effectiveMonthlyVnd =
    months > 0 ? Math.round(finalPriceVnd / months) : finalPriceVnd;

  return {
    months,
    grossVnd,
    discountPercent: safeDiscount,
    discountAmountVnd,
    finalPriceVnd,
    effectiveMonthlyVnd,
  };
}

export const INVOICE_TYPE_LABELS: Record<InvoiceType, string> = {
  recurring: 'Học phí định kỳ',
  one_off: 'Khoản thu một lần',
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  unpaid: 'Chưa thanh toán',
  partial: 'Đã thu một phần',
  paid: 'Đã thanh toán đủ',
  overdue: 'Quá hạn công nợ',
  void: 'Đã hủy',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Tiền mặt',
  bank_transfer: 'Chuyển khoản',
  vnpay_qr: 'VNPay-QR',
  momo: 'MoMo',
};

export function getCurrentVnMonthString(now = new Date()): string {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDefaultDueDateForMonthString(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return `${getCurrentVnMonthString()}-10`;
  }
  return `${month}-10`;
}

// NFR-07: Prevent CSV/Excel formula injection
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function validatePaymentAmount(
  amountVnd: number,
  remainingAmountVnd: number,
): string | null {
  if (!Number.isInteger(amountVnd) || amountVnd <= 0) {
    return 'Số tiền thanh toán phải là số nguyên lớn hơn 0.';
  }
  if (amountVnd > remainingAmountVnd) {
    return 'Số tiền thu không được vượt quá số tiền còn nợ của hóa đơn.';
  }
  return null;
}
