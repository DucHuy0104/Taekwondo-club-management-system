export type AttendanceStatus =
  | 'present'
  | 'absent_unexcused'
  | 'absent_excused'
  | 'late';

export type SessionStatus = 'scheduled' | 'completed' | 'cancelled_by_club';

export type AbsenceCountMode = 'unexcused_only' | 'all_absences';

export type RosterFilterTab = 'all' | 'unmarked' | 'absent' | 'late' | 'present';

export interface AttendanceDraftEntry {
  status: AttendanceStatus | null;
  trainingNote: string;
}

export interface AttendanceDraftSummary {
  totalStudents: number;
  markedCount: number;
  unmarkedCount: number;
  presentCount: number;
  lateCount: number;
  absentExcusedCount: number;
  absentUnexcusedCount: number;
}

export interface DateRangeFilter {
  fromDate: string;
  toDate: string;
}

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const VN_WEEKDAYS = [
  'CN',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7',
] as const;

export const ATTENDANCE_STATUS_ORDER: readonly AttendanceStatus[] = [
  'present',
  'late',
  'absent_excused',
  'absent_unexcused',
];

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Có mặt',
  late: 'Đi muộn',
  absent_excused: 'Vắng có phép',
  absent_unexcused: 'Vắng không phép',
};

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  scheduled: 'Chưa điểm danh',
  completed: 'Đã điểm danh',
  cancelled_by_club: 'CLB hủy buổi',
};

export const ABSENCE_COUNT_MODE_LABELS: Record<AbsenceCountMode, string> = {
  unexcused_only: 'Chỉ tính buổi vắng không phép',
  all_absences: 'Tính cả buổi vắng có phép và không phép',
};

export function formatAttendanceStatusVn(status: AttendanceStatus): string {
  return ATTENDANCE_STATUS_LABELS[status] || status;
}

export function formatSessionStatusVn(status: SessionStatus): string {
  return SESSION_STATUS_LABELS[status] || status;
}

export function formatAbsenceCountModeVn(mode: AbsenceCountMode): string {
  return ABSENCE_COUNT_MODE_LABELS[mode] || mode;
}

export function getVnDateString(now: Date = new Date(), offsetDays = 0): string {
  const vnTime = new Date(now.getTime() + VN_OFFSET_MS + offsetDays * DAY_MS);
  const year = vnTime.getUTCFullYear();
  const month = String(vnTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(vnTime.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDefaultAttendanceDateRange(
  now: Date = new Date(),
): DateRangeFilter {
  return {
    fromDate: getVnDateString(now, -7),
    toDate: getVnDateString(now, 14),
  };
}

export function getUpcomingSessionsDateRange(
  now: Date = new Date(),
  daysAhead = 14,
): DateRangeFilter {
  return {
    fromDate: getVnDateString(now, 0),
    toDate: getVnDateString(now, daysAhead),
  };
}

export function extractVnDateKey(isoOrDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    return isoOrDate;
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrDate.slice(0, 10);
  }
  return getVnDateString(parsed, 0);
}

export function isSessionTodayVn(
  sessionDate: string,
  now: Date = new Date(),
): boolean {
  return extractVnDateKey(sessionDate) === getVnDateString(now, 0);
}

export function formatSessionDateWithWeekdayVn(sessionDate: string): string {
  const parsed = new Date(sessionDate);
  if (Number.isNaN(parsed.getTime())) return sessionDate;
  const vnDate = new Date(parsed.getTime() + VN_OFFSET_MS);
  const weekday = VN_WEEKDAYS[vnDate.getUTCDay()];
  const day = String(vnDate.getUTCDate()).padStart(2, '0');
  const month = String(vnDate.getUTCMonth() + 1).padStart(2, '0');
  const year = vnDate.getUTCFullYear();
  return `${weekday}, ${day}/${month}/${year}`;
}

export function formatTimeVn(isoDateTime: string | null | undefined): string | null {
  if (!isoDateTime) return null;
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) return null;
  const vnDate = new Date(parsed.getTime() + VN_OFFSET_MS);
  const hours = String(vnDate.getUTCHours()).padStart(2, '0');
  const minutes = String(vnDate.getUTCMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function normalizeVietnameseSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterRosterByTab<T extends { studentId: string }>(
  roster: T[],
  drafts: Record<string, { status?: AttendanceStatus | null } | undefined>,
  tab: RosterFilterTab,
): T[] {
  if (tab === 'all') return roster;
  return roster.filter((item) => {
    const st = drafts[item.studentId]?.status ?? null;
    if (tab === 'unmarked') return st === null;
    if (tab === 'absent') {
      return st === 'absent_unexcused' || st === 'absent_excused';
    }
    if (tab === 'late') return st === 'late';
    if (tab === 'present') return st === 'present';
    return true;
  });
}

export function filterRoster<
  T extends { studentId: string; fullName: string; studentCode: string },
>(
  roster: T[],
  drafts: Record<string, { status?: AttendanceStatus | null } | undefined>,
  tab: RosterFilterTab,
  searchQuery = '',
): T[] {
  const byTab = filterRosterByTab(roster, drafts, tab);
  const normalizedQuery = normalizeVietnameseSearchText(searchQuery);
  if (!normalizedQuery) return byTab;

  return byTab.filter((item) => {
    const normalizedName = normalizeVietnameseSearchText(item.fullName);
    const normalizedCode = normalizeVietnameseSearchText(item.studentCode);
    return (
      normalizedName.includes(normalizedQuery) ||
      normalizedCode.includes(normalizedQuery)
    );
  });
}

export function cleanPersonDisplayName(fullName: string): string {
  return fullName.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

export function extractAtRiskClassNames(item: {
  classNames?: string[];
  classes?: Array<{ name: string }>;
}): string[] {
  if (Array.isArray(item.classNames) && item.classNames.length > 0) {
    return item.classNames;
  }
  if (Array.isArray(item.classes) && item.classes.length > 0) {
    return item.classes.map((cls) => cls.name).filter(Boolean);
  }
  return [];
}

export function summarizeAttendanceDraft(
  studentIds: string[],
  drafts: Record<string, { status?: AttendanceStatus | null } | undefined>,
): AttendanceDraftSummary {
  let markedCount = 0;
  let presentCount = 0;
  let lateCount = 0;
  let absentExcusedCount = 0;
  let absentUnexcusedCount = 0;

  for (const studentId of studentIds) {
    const status = drafts[studentId]?.status ?? null;
    if (status === 'present') {
      presentCount += 1;
      markedCount += 1;
    } else if (status === 'late') {
      lateCount += 1;
      markedCount += 1;
    } else if (status === 'absent_excused') {
      absentExcusedCount += 1;
      markedCount += 1;
    } else if (status === 'absent_unexcused') {
      absentUnexcusedCount += 1;
      markedCount += 1;
    }
  }

  return {
    totalStudents: studentIds.length,
    markedCount,
    unmarkedCount: Math.max(0, studentIds.length - markedCount),
    presentCount,
    lateCount,
    absentExcusedCount,
    absentUnexcusedCount,
  };
}

export function pickDefaultSessionId<
  T extends { id: string; sessionDate: string; status: SessionStatus },
>(
  sessions: T[],
  currentSelectedId: string | null,
  now: Date = new Date(),
): string | null {
  if (sessions.length === 0) return null;
  if (
    currentSelectedId &&
    sessions.some((session) => session.id === currentSelectedId)
  ) {
    return currentSelectedId;
  }

  const todayKey = getVnDateString(now, 0);
  const withKey = sessions.map((session) => ({
    session,
    dateKey: extractVnDateKey(session.sessionDate),
  }));

  const todaySessions = withKey.filter((item) => item.dateKey === todayKey);
  if (todaySessions.length > 0) {
    const todayScheduled = todaySessions.find(
      (item) => item.session.status === 'scheduled',
    );
    if (todayScheduled) return todayScheduled.session.id;
    const todayActive = todaySessions.find(
      (item) => item.session.status !== 'cancelled_by_club',
    );
    return (todayActive ?? todaySessions[0]).session.id;
  }

  const upcomingSessions = withKey
    .filter(
      (item) =>
        item.dateKey > todayKey && item.session.status !== 'cancelled_by_club',
    )
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  if (upcomingSessions.length > 0) {
    return upcomingSessions[0].session.id;
  }

  const pastSessions = withKey
    .filter(
      (item) =>
        item.dateKey < todayKey && item.session.status !== 'cancelled_by_club',
    )
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  if (pastSessions.length > 0) {
    return pastSessions[0].session.id;
  }

  return sessions[0].id;
}

export function buildAttendanceRecordsPayload(
  studentIds: string[],
  drafts: Record<string, AttendanceDraftEntry | undefined>,
  savedNotesByStudent?: Record<string, string | null | undefined>,
): Array<{
  studentId: string;
  status: AttendanceStatus;
  trainingNote?: string;
}> {
  const records: Array<{
    studentId: string;
    status: AttendanceStatus;
    trainingNote?: string;
  }> = [];

  for (const studentId of studentIds) {
    const entry = drafts[studentId];
    if (!entry?.status) continue;
    const trimmedNote = entry.trainingNote.trim();
    const hadSavedNote = Boolean(savedNotesByStudent?.[studentId]?.trim());

    if (trimmedNote) {
      records.push({
        studentId,
        status: entry.status,
        trainingNote: trimmedNote,
      });
    } else if (hadSavedNote) {
      records.push({
        studentId,
        status: entry.status,
        trainingNote: '',
      });
    } else {
      records.push({
        studentId,
        status: entry.status,
      });
    }
  }

  return records;
}
