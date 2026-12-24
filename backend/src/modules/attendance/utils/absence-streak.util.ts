import { AttendanceStatus, SessionStatus } from '@prisma/client';

export type AbsenceCountMode = 'unexcused_only' | 'all_absences';

export interface AttendanceStreakRecord {
  sessionId: string;
  sessionDate: Date;
  sessionStatus: SessionStatus;
  attendanceStatus: AttendanceStatus;
}

export interface AbsenceStreakResult {
  count: number;
  streakStartSessionId: string | null;
  lastAbsentDate: Date | null;
}

export function isCountedAsAbsence(
  status: AttendanceStatus,
  mode: AbsenceCountMode = 'unexcused_only',
): boolean {
  if (mode === 'all_absences') {
    return (
      status === AttendanceStatus.absent_unexcused ||
      status === AttendanceStatus.absent_excused
    );
  }
  return status === AttendanceStatus.absent_unexcused;
}

/**
 * Pure function calculating the latest consecutive absence streak (BR-01, OQ-13).
 *
 * Expects `records` sorted newest -> oldest (sessionDate DESC, startTime DESC).
 * - Sessions with `sessionStatus === 'cancelled_by_club'` are ignored (neither increment nor break the streak).
 * - Stops counting at the first non-cancelled record that is not counted as an absence under `mode`.
 */
export function calculateConsecutiveAbsences(
  records: AttendanceStreakRecord[],
  mode: AbsenceCountMode = 'unexcused_only',
): AbsenceStreakResult {
  let count = 0;
  let streakStartSessionId: string | null = null;
  let lastAbsentDate: Date | null = null;

  for (const record of records) {
    if (record.sessionStatus === SessionStatus.cancelled_by_club) {
      continue;
    }

    if (!isCountedAsAbsence(record.attendanceStatus, mode)) {
      break;
    }

    count += 1;
    if (lastAbsentDate === null) {
      lastAbsentDate = record.sessionDate;
    }
    streakStartSessionId = record.sessionId;
  }

  return {
    count,
    streakStartSessionId,
    lastAbsentDate,
  };
}
