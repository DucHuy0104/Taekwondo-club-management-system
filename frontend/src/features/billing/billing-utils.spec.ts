import { describe, expect, it } from 'vitest';
import {
  calculateTuitionPlanTotal,
  escapeCsvCell,
  getCurrentVnMonthString,
  getDefaultDueDateForMonthString,
  validatePaymentAmount,
} from './billing-utils';

describe('billing-utils (FR-22, BR-14, NFR-07)', () => {
  it('computes current month in Asia/Ho_Chi_Minh timezone', () => {
    // 2026-11-30T18:00:00Z is 2026-12-01 01:00:00 +07:00
    expect(getCurrentVnMonthString(new Date('2026-11-30T18:00:00.000Z'))).toBe(
      '2026-12',
    );
    expect(getDefaultDueDateForMonthString('2026-12')).toBe('2026-12-10');
  });

  it('validates payment amount against remaining invoice debt (BR-14)', () => {
    expect(validatePaymentAmount(0, 500000)).not.toBeNull();
    expect(validatePaymentAmount(600000, 500000)).not.toBeNull();
    expect(validatePaymentAmount(250000, 500000)).toBeNull();
    expect(validatePaymentAmount(500000, 500000)).toBeNull();
  });

  it('calculates tuition plan total from monthly price, cycle multiplier (x1/x3/x12), and discount %', () => {
    expect(calculateTuitionPlanTotal(500000, 'monthly', 0)).toEqual({
      months: 1,
      grossVnd: 500000,
      discountPercent: 0,
      discountAmountVnd: 0,
      finalPriceVnd: 500000,
      effectiveMonthlyVnd: 500000,
    });
    expect(calculateTuitionPlanTotal(500000, 'quarterly', 10)).toEqual({
      months: 3,
      grossVnd: 1500000,
      discountPercent: 10,
      discountAmountVnd: 150000,
      finalPriceVnd: 1350000,
      effectiveMonthlyVnd: 450000,
    });
    expect(calculateTuitionPlanTotal(500000, 'yearly', 15)).toEqual({
      months: 12,
      grossVnd: 6000000,
      discountPercent: 15,
      discountAmountVnd: 900000,
      finalPriceVnd: 5100000,
      effectiveMonthlyVnd: 425000,
    });
  });

  it('escapes formula injection characters for CSV export (NFR-07)', () => {
    expect(escapeCsvCell('=SUM(A1:A10)')).toBe('"\'=SUM(A1:A10)"');
    expect(escapeCsvCell('+cmd|test')).toBe('"\'+cmd|test"');
    expect(escapeCsvCell('Nguyễn "A"')).toBe('"Nguyễn ""A"""');
  });
});
