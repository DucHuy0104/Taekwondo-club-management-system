import { describe, expect, it } from 'vitest';
import { formatApiError } from '@/shared/api/client';
import { formatDateTimeVn, formatDateVn, formatVnd } from './format';

describe('format utils (NFR-06, Vietnamese locale)', () => {
  it('formats VND integers and BigInt with Vietnamese grouping', () => {
    expect(formatVnd(1500000)).toBe('1.500.000 ₫');
    expect(formatVnd(BigInt(500000))).toBe('500.000 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
  });

  it('formats UTC timestamp into dd/MM/yyyy and dd/MM/yyyy HH:mm in Asia/Ho_Chi_Minh timezone', () => {
    // 2026-12-22T18:05:00Z = 2026-12-23 01:05:00 ICT (UTC+7)
    expect(formatDateVn('2026-12-22T18:05:00.000Z')).toBe('23/12/2026');
    expect(formatDateTimeVn('2026-12-22T18:05:00.000Z')).toContain('23/12/2026');
    expect(formatDateTimeVn('2026-12-22T18:05:00.000Z')).toContain('01:05');
  });

  it('formatApiError joins validation details with main message', () => {
    const text = formatApiError(
      {
        code: 'BAD_REQUEST',
        message: 'Dữ liệu đầu vào không hợp lệ.',
        details: ['Ngày sinh phải đúng định dạng YYYY-MM-DD (năm gồm 4 chữ số).'],
      },
      'Lỗi mặc định',
    );
    expect(text).toContain('Dữ liệu đầu vào không hợp lệ.');
    expect(text).toContain('YYYY-MM-DD');
  });
});
