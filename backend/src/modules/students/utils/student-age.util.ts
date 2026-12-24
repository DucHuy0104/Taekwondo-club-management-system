/**
 * Returns today's calendar date in Asia/Ho_Chi_Minh (fixed UTC+7, no DST)
 * encoded as a UTC midnight Date object for deterministic age comparisons.
 */
export function getVnTodayUtcDate(now: Date = new Date()): Date {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return new Date(
    Date.UTC(
      vnTime.getUTCFullYear(),
      vnTime.getUTCMonth(),
      vnTime.getUTCDate(),
    ),
  );
}

export function calculateAge(
  dateOfBirth: Date,
  referenceDate: Date = getVnTodayUtcDate(),
): number {
  let age = referenceDate.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dateOfBirth.getUTCMonth();

  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < dateOfBirth.getUTCDate())
  ) {
    age -= 1;
  }

  return age;
}
