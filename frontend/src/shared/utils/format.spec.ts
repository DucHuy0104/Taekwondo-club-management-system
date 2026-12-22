import { describe, expect, it } from 'vitest';
import { formatDateVn, formatVnd } from './format';

describe('format utils (NFR-06, Vietnamese locale)', () => {
  it('formats VND integers and BigInt with Vietnamese grouping', () => {
    expect(formatVnd(1500000)).toBe('1.500.000 ₫');
    expect(formatVnd(BigInt(500000))).toBe('500.000 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
  });

  it('formats UTC timestamp into dd/MM/yyyy in Asia/Ho_Chi_Minh timezone', () => {
    // 2026-12-22T18:00:00Z = 2026-12-23 01:00:00 ICT (UTC+7)
    expect(formatDateVn('2026-12-22T18:00:00.000Z')).toBe('23/12/2026');
  });
});
