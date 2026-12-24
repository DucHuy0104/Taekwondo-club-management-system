import { describe, expect, it } from 'vitest';
import {
  calculateStudentAge,
  getVnTodayIsoString,
  getVnTodayUtcDate,
  requiresGuardianConsent,
} from './student-rules';

describe('student-rules (BR-04 age & guardian consent boundary)', () => {
  const ref = new Date('2026-12-22T00:00:00.000Z');

  it('requires guardian consent when student is under 16', () => {
    // 15 years old (birthday tomorrow)
    expect(calculateStudentAge('2010-12-23', ref)).toBe(15);
    expect(requiresGuardianConsent('2010-12-23', 16, ref)).toBe(true);
  });

  it('does not require guardian consent when student is exactly 16 or older', () => {
    // Exactly 16 today
    expect(calculateStudentAge('2010-12-22', ref)).toBe(16);
    expect(requiresGuardianConsent('2010-12-22', 16, ref)).toBe(false);
  });

  it('computes today in Vietnam timezone (UTC+7) consistently across UTC evening rollover', () => {
    // 2026-12-24 17:30 UTC is 2026-12-25 00:30 in Vietnam (UTC+7)
    const utcEvening = new Date('2026-12-24T17:30:00.000Z');
    expect(getVnTodayIsoString(utcEvening)).toBe('2026-12-25');
    expect(calculateStudentAge('2010-12-25', getVnTodayUtcDate(utcEvening))).toBe(
      16,
    );
  });
});
