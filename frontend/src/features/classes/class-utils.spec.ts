import { describe, expect, it } from 'vitest';
import { formatDayOfWeekVn, getCapacitySummary } from './class-utils';

describe('class-utils (FR-10, BR-09)', () => {
  it('formats ISO dayOfWeek 1..7 into Vietnamese day labels', () => {
    expect(formatDayOfWeekVn(1)).toBe('Thứ 2');
    expect(formatDayOfWeekVn(6)).toBe('Thứ 7');
    expect(formatDayOfWeekVn(7)).toBe('Chủ Nhật');
  });

  it('computes capacity summary and detects full class', () => {
    expect(getCapacitySummary(10, 20)).toEqual({
      percent: 50,
      isFull: false,
      label: '10/20',
    });
    expect(getCapacitySummary(20, 20)).toEqual({
      percent: 100,
      isFull: true,
      label: '20/20',
    });
  });
});
