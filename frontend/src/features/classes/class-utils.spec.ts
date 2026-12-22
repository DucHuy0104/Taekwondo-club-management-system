import { describe, expect, it } from 'vitest';
import { formatDayOfWeekVn, getCapacitySummary } from './class-utils';

describe('class-utils (FR-10, BR-09, CR-02)', () => {
  it('formats ISO dayOfWeek 1..7 into Vietnamese day labels', () => {
    expect(formatDayOfWeekVn(1)).toBe('Thứ 2');
    expect(formatDayOfWeekVn(6)).toBe('Thứ 7');
    expect(formatDayOfWeekVn(7)).toBe('Chủ Nhật');
  });

  it('supports both unlimited (0) and capped (>0) class capacity summaries (CR-02)', () => {
    expect(getCapacitySummary(12, 0)).toEqual({
      isUnlimited: true,
      isFull: false,
      label: '12 (Không giới hạn)',
    });
    expect(getCapacitySummary(10, 20)).toEqual({
      isUnlimited: false,
      isFull: false,
      label: '10/20',
    });
    expect(getCapacitySummary(20, 20)).toEqual({
      isUnlimited: false,
      isFull: true,
      label: '20/20',
    });
  });
});
