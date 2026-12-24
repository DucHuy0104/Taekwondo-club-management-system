import { apiFetch } from '@/shared/api/client';
import {
  AbsenceCountMode,
  AttendanceStatus,
  SessionStatus,
} from './attendance-utils';

export interface AttendanceSettings {
  absenceAlertThreshold: number;
  absenceCountMode: AbsenceCountMode;
}

export interface AttendanceSessionListItem {
  id: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  status: SessionStatus;
  canEdit?: boolean;
  editLockedReason?: string | null;
  trainingClass: {
    id: string;
    code: string;
    name: string;
    colorHex: string;
    branch: { id: string; code: string; name: string };
  };
  instructorName: string;
  substituteInstructorName: string | null;
  enrolledCount: number;
  markedCount: number;
  presentCount: number;
  lateCount: number;
  absentExcusedCount: number;
  absentUnexcusedCount: number;
}

export interface AttendanceSessionsResponse {
  items: AttendanceSessionListItem[];
  settings: AttendanceSettings;
}

export interface AttendanceSessionsQuery {
  classId?: string;
  branchId?: string;
  fromDate?: string;
  toDate?: string;
  status?: SessionStatus;
}

export interface AttendanceRosterItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  studentStatus: string;
  currentBelt: { name: string; colorHex: string } | null;
  attendance: {
    id: string;
    status: AttendanceStatus;
    trainingNote: string | null;
    checkedInAt?: string | null;
    updatedAt: string;
  } | null;
  consecutiveAbsenceCount: number;
  isAlertTriggered: boolean;
}

export interface AttendanceSessionDetailResponse {
  session: {
    id: string;
    classId: string;
    classCode: string;
    className: string;
    colorHex: string;
    branch: { id: string; code: string; name: string };
    sessionDate: string;
    startTime: string;
    endTime: string;
    status: SessionStatus;
    canEdit?: boolean;
    editLockedReason?: string | null;
    instructorName: string;
    substituteInstructorName: string | null;
  };
  settings: AttendanceSettings;
  roster: AttendanceRosterItem[];
}

export interface AttendanceRecordInput {
  studentId: string;
  status: AttendanceStatus;
  trainingNote?: string;
}

export interface SaveAttendanceRecordsPayload {
  records: AttendanceRecordInput[];
}

export interface TriggeredAbsenceAlert {
  studentId: string;
  studentCode: string;
  fullName: string;
  consecutiveAbsenceCount: number;
  threshold: number;
  dedupeKey: string;
}

export interface SaveAttendanceRecordsResponse {
  sessionId: string;
  sessionStatus: SessionStatus;
  savedCount: number;
  triggeredAlerts: TriggeredAbsenceAlert[];
  message: string;
}

export interface LateCheckInPayload {
  studentId: string;
  trainingNote?: string;
}

export interface LateCheckInResponse {
  sessionId: string;
  sessionStatus: SessionStatus;
  record: {
    id: string;
    studentId: string;
    status: AttendanceStatus;
    trainingNote: string | null;
    checkedInAt: string | null;
    updatedAt: string;
  };
  consecutiveAbsenceCount: number;
  message: string;
}

export interface StudentAttendanceHistoryItem {
  id: string;
  sessionId: string;
  status: AttendanceStatus;
  trainingNote: string | null;
  checkedInAt?: string | null;
  updatedAt: string;
  markedByName: string | null;
  session: {
    id: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    status: SessionStatus;
    classId: string;
    classCode: string;
    className: string;
    colorHex: string;
    branch: { id: string; code: string; name: string };
    instructorName: string;
    substituteInstructorName: string | null;
  };
}

export interface StudentAttendanceHistoryResponse {
  student: {
    id: string;
    studentCode: string;
    fullName: string;
    status: string;
    branch: { id: string; code: string; name: string };
    currentBelt: {
      id: string;
      code: string;
      name: string;
      colorHex: string;
    } | null;
  };
  summary: {
    totalMarked: number;
    present: number;
    late: number;
    absentExcused: number;
    absentUnexcused: number;
    attendanceRatePercent: number;
    currentAbsenceStreak: number;
    alertThreshold: number;
  };
  items: StudentAttendanceHistoryItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface AtRiskStudentItem {
  studentId: string;
  studentCode: string;
  fullName: string;
  studentStatus: string;
  currentBelt: { name: string; colorHex: string } | null;
  branch: { id: string; code: string; name: string };
  classes: Array<{ id: string; code: string; name: string }>;
  guardianName: string | null;
  guardianPhone: string | null;
  consecutiveAbsenceCount: number;
  threshold: number;
  lastAbsentDate: string | null;
  streakStartSessionId: string | null;
}

export interface RecentAbsenceAlertDetails {
  sessionId?: string;
  streakCount?: number;
  threshold?: number;
  countMode?: AbsenceCountMode;
  streakStartSessionId?: string;
  dedupeKey?: string;
}

export interface RecentAbsenceAlertItem {
  id: string;
  studentId: string;
  studentCode: string | null;
  studentName: string | null;
  actorName: string | null;
  actorRole: string | null;
  createdAt: string;
  details: RecentAbsenceAlertDetails | null;
}

export interface AttendanceAlertsResponse {
  threshold: number;
  countMode: AbsenceCountMode;
  atRiskStudents: AtRiskStudentItem[];
  recentAlerts: RecentAbsenceAlertItem[];
}

export async function fetchAttendanceSessions(
  query: AttendanceSessionsQuery = {},
): Promise<AttendanceSessionsResponse> {
  const qs = new URLSearchParams();
  if (query.classId) qs.set('classId', query.classId);
  if (query.branchId) qs.set('branchId', query.branchId);
  if (query.fromDate) qs.set('fromDate', query.fromDate);
  if (query.toDate) qs.set('toDate', query.toDate);
  if (query.status) qs.set('status', query.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<AttendanceSessionsResponse>(`/attendance/sessions${suffix}`);
}

export async function fetchAttendanceSessionDetail(
  sessionId: string,
): Promise<AttendanceSessionDetailResponse> {
  return apiFetch<AttendanceSessionDetailResponse>(
    `/attendance/sessions/${encodeURIComponent(sessionId)}`,
  );
}

export async function saveAttendanceRecords(
  sessionId: string,
  payload: SaveAttendanceRecordsPayload,
): Promise<SaveAttendanceRecordsResponse> {
  return apiFetch<SaveAttendanceRecordsResponse>(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/records`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    },
  );
}

export async function recordLateCheckIn(
  sessionId: string,
  payload: LateCheckInPayload,
): Promise<LateCheckInResponse> {
  return apiFetch<LateCheckInResponse>(
    `/attendance/sessions/${encodeURIComponent(sessionId)}/late-checkin`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchStudentAttendanceHistory(
  studentId: string,
  page = 1,
  pageSize = 20,
): Promise<StudentAttendanceHistoryResponse> {
  const qs = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  return apiFetch<StudentAttendanceHistoryResponse>(
    `/attendance/students/${encodeURIComponent(studentId)}?${qs.toString()}`,
  );
}

export async function fetchAttendanceAlerts(
  query: { classId?: string; branchId?: string } = {},
): Promise<AttendanceAlertsResponse> {
  const qs = new URLSearchParams();
  if (query.classId) qs.set('classId', query.classId);
  if (query.branchId) qs.set('branchId', query.branchId);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<AttendanceAlertsResponse>(`/attendance/alerts${suffix}`);
}
