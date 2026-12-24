const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export function getVnTodayUtcDate(now: Date = new Date()): Date {
  const vnTime = new Date(now.getTime() + VN_OFFSET_MS);
  return new Date(
    Date.UTC(
      vnTime.getUTCFullYear(),
      vnTime.getUTCMonth(),
      vnTime.getUTCDate(),
    ),
  );
}

export function getVnTodayIsoString(now: Date = new Date()): string {
  return getVnTodayUtcDate(now).toISOString().slice(0, 10);
}

export function calculateStudentAge(
  dateOfBirthIso: string,
  referenceDate: Date = getVnTodayUtcDate(),
): number | null {
  if (!dateOfBirthIso) return null;
  const dob = new Date(dateOfBirthIso);
  if (Number.isNaN(dob.getTime())) return null;

  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

export function requiresGuardianConsent(
  dateOfBirthIso: string,
  minIndependentAge = 16,
  referenceDate: Date = getVnTodayUtcDate(),
): boolean {
  const age = calculateStudentAge(dateOfBirthIso, referenceDate);
  if (age === null) return false;
  return age < minIndependentAge;
}
