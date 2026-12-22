export function calculateStudentAge(
  dateOfBirthIso: string,
  referenceDate: Date = new Date(),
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
  referenceDate: Date = new Date(),
): boolean {
  const age = calculateStudentAge(dateOfBirthIso, referenceDate);
  if (age === null) return false;
  return age < minIndependentAge;
}
