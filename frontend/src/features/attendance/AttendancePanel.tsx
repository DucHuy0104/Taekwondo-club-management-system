'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ToastBanner } from '@/shared/ui/ToastBanner';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/format';
import {
  fetchClasses,
  generateClassSessions,
  TrainingClassItem,
} from '../classes/api';
import {
  AttendanceAlertsResponse,
  AttendanceSessionDetailResponse,
  AttendanceSessionListItem,
  AttendanceSettings,
  fetchAttendanceAlerts,
  fetchAttendanceSessionDetail,
  fetchAttendanceSessions,
  fetchStudentAttendanceHistory,
  recordLateCheckIn,
  saveAttendanceRecords,
  StudentAttendanceHistoryResponse,
  TriggeredAbsenceAlert,
} from './api';
import {
  ATTENDANCE_STATUS_LABELS,
  AttendanceDraftEntry,
  AttendanceStatus,
  buildAttendanceRecordsPayload,
  cleanPersonDisplayName,
  extractAtRiskClassNames,
  filterRoster,
  formatAbsenceCountModeVn,
  formatAttendanceStatusVn,
  formatSessionDateWithWeekdayVn,
  formatSessionStatusVn,
  formatTimeVn,
  getDefaultAttendanceDateRange,
  getUpcomingSessionsDateRange,
  isSessionTodayVn,
  pickDefaultSessionId,
  RosterFilterTab,
  SessionStatus,
  summarizeAttendanceDraft,
} from './attendance-utils';

const COACH_STATUS_ORDER: readonly AttendanceStatus[] = [
  'present',
  'absent_unexcused',
  'absent_excused',
  'late',
];

interface AttendancePanelProps {
  canManage: boolean;
  onNavigateClasses: () => void;
}

const DEFAULT_SETTINGS: AttendanceSettings = {
  absenceAlertThreshold: 3,
  absenceCountMode: 'unexcused_only',
};

const STUDENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ duyệt',
  trial: 'Tập thử',
  active: 'Đang học',
  on_hold: 'Bảo lưu',
  locked: 'Đang khóa',
  archived: 'Đã lưu trữ',
};

const SESSION_BADGE_STYLES: Record<SessionStatus, string> = {
  scheduled: 'border-amber-200 bg-amber-50 text-amber-800',
  completed: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  cancelled_by_club: 'border-red-200 bg-red-50 text-red-700',
};

const STATUS_BUTTON_SELECTED_STYLES: Record<AttendanceStatus, string> = {
  present: 'border-emerald-700 bg-emerald-700 text-white font-semibold',
  late: 'border-amber-600 bg-amber-100 text-amber-950 font-semibold ring-1 ring-amber-600',
  absent_excused: 'border-sky-700 bg-sky-700 text-white font-semibold',
  absent_unexcused: 'border-red-700 bg-red-700 text-white font-semibold',
};

const HISTORY_STATUS_BADGE_STYLES: Record<AttendanceStatus, string> = {
  present: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  late: 'border-amber-200 bg-amber-50 text-amber-900',
  absent_excused: 'border-sky-200 bg-sky-50 text-sky-800',
  absent_unexcused: 'border-red-200 bg-red-50 text-red-700',
};

function formatInstructorLabel(rawName: string): string {
  const cleaned = cleanPersonDisplayName(rawName);
  return cleaned.replace(/^HLV\s+/i, '').trim() || cleaned;
}

export function AttendancePanel({
  canManage,
  onNavigateClasses,
}: AttendancePanelProps) {
  const initialRange = useMemo(() => getDefaultAttendanceDateRange(), []);
  const [classFilter, setClassFilter] = useState('');
  const [fromDate, setFromDate] = useState(initialRange.fromDate);
  const [toDate, setToDate] = useState(initialRange.toDate);
  const [statusFilter, setStatusFilter] = useState<SessionStatus | ''>('');

  const [classes, setClasses] = useState<TrainingClassItem[]>([]);
  const [sessions, setSessions] = useState<AttendanceSessionListItem[]>([]);
  const [settings, setSettings] = useState<AttendanceSettings>(DEFAULT_SETTINGS);
  const [alerts, setAlerts] = useState<AttendanceAlertsResponse | null>(null);
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const [recentAlertsExpanded, setRecentAlertsExpanded] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionDetail, setSessionDetail] =
    useState<AttendanceSessionDetailResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, AttendanceDraftEntry>>({});

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lateCheckingStudentId, setLateCheckingStudentId] = useState<
    string | null
  >(null);
  const [rosterFilter, setRosterFilter] = useState<RosterFilterTab>('all');
  const [rosterSearch, setRosterSearch] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [generatingSessions, setGeneratingSessions] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);
  const [triggeredAlertsBanner, setTriggeredAlertsBanner] = useState<
    TriggeredAbsenceAlert[]
  >([]);

  const [historyStudent, setHistoryStudent] = useState<{
    studentId: string;
    fullName: string;
    studentCode: string;
  } | null>(null);
  const [historyData, setHistoryData] =
    useState<StudentAttendanceHistoryResponse | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  const listRequestSeqRef = useRef(0);
  const detailRequestSeqRef = useRef(0);
  const selectedSessionIdRef = useRef<string | null>(null);
  const rosterSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    selectedSessionIdRef.current = selectedSessionId;
  }, [selectedSessionId]);

  useEffect(() => {
    let active = true;
    fetchClasses()
      .then((res) => {
        if (active) setClasses(res.items);
      })
      .catch(() => {
        // Non-blocking: sessions still load without class dropdown options
      });
    return () => {
      active = false;
    };
  }, []);

  const loadSessionDetail = useCallback(async (sessionId: string) => {
    const reqId = ++detailRequestSeqRef.current;
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const detail = await fetchAttendanceSessionDetail(sessionId);
      if (reqId !== detailRequestSeqRef.current) return;
      setSessionDetail(detail);
      setSettings(detail.settings);
      const nextDrafts: Record<string, AttendanceDraftEntry> = {};
      for (const student of detail.roster) {
        nextDrafts[student.studentId] = {
          status: student.attendance?.status ?? null,
          trainingNote: student.attendance?.trainingNote ?? '',
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      if (reqId !== detailRequestSeqRef.current) return;
      setSessionDetail(null);
      setDrafts({});
      setDetailError(
        formatApiError(err, 'Không thể tải danh sách điểm danh của buổi học.'),
      );
    } finally {
      if (reqId === detailRequestSeqRef.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  const loadSessionsAndAlerts = useCallback(
    async (preferredSessionId?: string | null) => {
      if (fromDate && toDate && fromDate > toDate) {
        listRequestSeqRef.current += 1;
        setLoadingList(false);
        setError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
        return;
      }

      const reqId = ++listRequestSeqRef.current;
      setLoadingList(true);
      setError(null);

      try {
        const [sessionsRes, alertsRes] = await Promise.all([
          fetchAttendanceSessions({
            classId: classFilter || undefined,
            fromDate: fromDate || undefined,
            toDate: toDate || undefined,
            status: statusFilter || undefined,
          }),
          fetchAttendanceAlerts({
            classId: classFilter || undefined,
          }).catch(() => null),
        ]);

        if (reqId !== listRequestSeqRef.current) return;

        setSessions(sessionsRes.items);
        setSettings(sessionsRes.settings);
        setAlerts(alertsRes);

        const currentTarget =
          preferredSessionId !== undefined
            ? preferredSessionId
            : selectedSessionIdRef.current;
        const nextSelectedId = pickDefaultSessionId(
          sessionsRes.items,
          currentTarget,
        );
        if (nextSelectedId !== selectedSessionIdRef.current) {
          setRosterFilter('all');
          setRosterSearch('');
        }
        setSelectedSessionId(nextSelectedId);

        if (nextSelectedId) {
          await loadSessionDetail(nextSelectedId);
        } else {
          detailRequestSeqRef.current += 1;
          setSessionDetail(null);
          setDrafts({});
          setDetailError(null);
        }
      } catch (err) {
        if (reqId !== listRequestSeqRef.current) return;
        setError(
          formatApiError(err, 'Không thể tải danh sách buổi học và cảnh báo.'),
        );
      } finally {
        if (reqId === listRequestSeqRef.current) {
          setLoadingList(false);
        }
      }
    },
    [classFilter, fromDate, toDate, statusFilter, loadSessionDetail],
  );

  useEffect(() => {
    void loadSessionsAndAlerts();
  }, [loadSessionsAndAlerts]);

  useEffect(() => {
    if (!historyStudent) return;
    let active = true;
    setHistoryLoading(true);
    setHistoryError(null);
    fetchStudentAttendanceHistory(historyStudent.studentId, historyPage, 10)
      .then((res) => {
        if (active) setHistoryData(res);
      })
      .catch((err) => {
        if (active) {
          setHistoryError(
            formatApiError(err, 'Không thể tải lịch sử điểm danh của học viên.'),
          );
        }
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyStudent, historyPage]);

  useEffect(() => {
    if (!historyStudent) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setHistoryStudent(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyStudent]);

  function handleSelectSession(sessionId: string, scrollToRoster = false) {
    setSelectedSessionId(sessionId);
    setRosterFilter('all');
    setRosterSearch('');
    setTriggeredAlertsBanner([]);
    void loadSessionDetail(sessionId);
    if (scrollToRoster && typeof window !== 'undefined' && window.innerWidth < 1024) {
      rosterSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  }

  function handleStatusChange(studentId: string, status: AttendanceStatus) {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status,
        trainingNote: prev[studentId]?.trainingNote ?? '',
      },
    }));
  }

  function handleNoteChange(studentId: string, trainingNote: string) {
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status ?? null,
        trainingNote,
      },
    }));
  }

  function handleMarkAllPresent() {
    if (!sessionDetail || !canEditSession) {
      return;
    }
    setDrafts((prev) => {
      const next: Record<string, AttendanceDraftEntry> = { ...prev };
      for (const student of sessionDetail.roster) {
        next[student.studentId] = {
          status: 'present',
          trainingNote: prev[student.studentId]?.trainingNote ?? '',
        };
      }
      return next;
    });
  }

  async function handleLateCheckIn(student: {
    studentId: string;
    fullName: string;
  }) {
    if (!sessionDetail || !canEditSession || lateCheckingStudentId || saving) {
      return;
    }

    setLateCheckingStudentId(student.studentId);
    setDetailError(null);
    try {
      const noteValue = drafts[student.studentId]?.trainingNote?.trim();
      const res = await recordLateCheckIn(sessionDetail.session.id, {
        studentId: student.studentId,
        ...(noteValue ? { trainingNote: noteValue } : {}),
      });
      setToast({
        type: 'success',
        message: `${res.message.replace(/\.$/, '')} — ${student.fullName}.`,
      });
      setTriggeredAlertsBanner([]);
      setRosterFilter('all');
      setRosterSearch('');
      await loadSessionsAndAlerts(sessionDetail.session.id);
    } catch (err) {
      const msg = formatApiError(
        err,
        'Không thể thực hiện điểm danh bù cho học viên này.',
      );
      setDetailError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setLateCheckingStudentId(null);
    }
  }

  async function handleSaveAttendance() {
    if (!sessionDetail || saving || !canEditSession) return;

    const studentIds = sessionDetail.roster.map((item) => item.studentId);
    const savedNotesByStudent: Record<string, string | null> = {};
    for (const item of sessionDetail.roster) {
      savedNotesByStudent[item.studentId] = item.attendance?.trainingNote ?? null;
    }

    const records = buildAttendanceRecordsPayload(
      studentIds,
      drafts,
      savedNotesByStudent,
    );

    if (records.length === 0) {
      setDetailError('Vui lòng chọn trạng thái điểm danh cho ít nhất một học viên.');
      return;
    }

    setSaving(true);
    setDetailError(null);
    try {
      const res = await saveAttendanceRecords(sessionDetail.session.id, {
        records,
      });

      setToast({
        type: 'success',
        message:
          res.message ||
          `Đã lưu điểm danh cho ${res.savedCount} học viên thành công.`,
      });
      setTriggeredAlertsBanner(res.triggeredAlerts ?? []);

      await loadSessionsAndAlerts(sessionDetail.session.id);
    } catch (err) {
      const errMessage = formatApiError(
        err,
        'Không thể lưu kết quả điểm danh. Vui lòng thử lại.',
      );
      setDetailError(errMessage);
      setToast({ type: 'error', message: errMessage });
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateUpcomingSessions() {
    if (!canManage || !classFilter || generatingSessions) return;
    setGeneratingSessions(true);
    setError(null);
    const upcomingRange = getUpcomingSessionsDateRange(new Date(), 14);
    try {
      const res = await generateClassSessions(
        classFilter,
        upcomingRange.fromDate,
        upcomingRange.toDate,
      );
      setToast({
        type: 'success',
        message:
          res.message ||
          `Đã sinh thêm ${res.createdCount} buổi học trong 14 ngày tới.`,
      });
      await loadSessionsAndAlerts();
    } catch (err) {
      const msg = formatApiError(
        err,
        'Không thể sinh lịch buổi học cho lớp đã chọn.',
      );
      setError(msg);
      setToast({ type: 'error', message: msg });
    } finally {
      setGeneratingSessions(false);
    }
  }

  function openStudentHistory(student: {
    studentId: string;
    fullName: string;
    studentCode: string;
  }) {
    setHistoryStudent(student);
    setHistoryPage(1);
    setHistoryData(null);
    setHistoryError(null);
  }

  const rosterStudentIds = useMemo(
    () => sessionDetail?.roster.map((item) => item.studentId) ?? [],
    [sessionDetail],
  );

  const draftSummary = useMemo(
    () => summarizeAttendanceDraft(rosterStudentIds, drafts),
    [rosterStudentIds, drafts],
  );

  const activeThreshold =
    sessionDetail?.settings.absenceAlertThreshold ??
    alerts?.threshold ??
    settings.absenceAlertThreshold;

  const isSelectedSessionCancelled =
    sessionDetail?.session.status === 'cancelled_by_club';

  const canEditSession =
    Boolean(sessionDetail) &&
    !isSelectedSessionCancelled &&
    sessionDetail?.session.canEdit !== false;

  const isEditWindowExpired =
    Boolean(sessionDetail) &&
    !isSelectedSessionCancelled &&
    sessionDetail?.session.canEdit === false;

  const filteredRoster = useMemo(
    () =>
      filterRoster(
        sessionDetail?.roster ?? [],
        drafts,
        rosterFilter,
        rosterSearch,
      ),
    [sessionDetail, drafts, rosterFilter, rosterSearch],
  );

  const hasActiveRosterFilter =
    rosterFilter !== 'all' || rosterSearch.trim().length > 0;

  const absentTotalCount =
    draftSummary.absentUnexcusedCount + draftSummary.absentExcusedCount;

  const atRiskStudents = alerts?.atRiskStudents ?? [];
  const recentAlerts = alerts?.recentAlerts ?? [];
  const visibleAtRiskStudents = alertsExpanded
    ? atRiskStudents
    : atRiskStudents.slice(0, 4);

  const selectedClassName = useMemo(() => {
    if (!classFilter) return null;
    return classes.find((c) => c.id === classFilter)?.name ?? null;
  }, [classes, classFilter]);

  return (
    <div className="space-y-4">
      <ToastBanner
        message={toast?.message ?? null}
        type={toast?.type ?? 'success'}
        onDismiss={() => setToast(null)}
      />

      {/* Khu vực Cảnh báo vắng liên tiếp */}
      {alerts && (atRiskStudents.length > 0 || recentAlerts.length > 0) && (
        <section
          aria-label="Cảnh báo học viên vắng liên tiếp"
          className={`rounded-lg border p-4 ${
            atRiskStudents.length > 0
              ? 'border-amber-300 bg-amber-50'
              : 'border-slate-200 bg-white'
          }`}
        >
          {atRiskStudents.length > 0 && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white"
                    aria-hidden="true"
                  >
                    !
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-amber-950">
                      Cảnh báo vắng liên tiếp ({atRiskStudents.length} học viên đạt từ{' '}
                      {alerts.threshold} buổi trở lên)
                    </h2>
                    <p className="mt-0.5 text-xs text-amber-900">
                      Quy tắc theo dõi hiện tại:{' '}
                      {formatAbsenceCountModeVn(alerts.countMode)}. Nên liên hệ phụ
                      huynh để nắm tình hình chuyên cần.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {atRiskStudents.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setAlertsExpanded((prev) => !prev)}
                      className="min-h-[36px] rounded-md border border-amber-400 bg-white px-3 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100"
                    >
                      {alertsExpanded
                        ? 'Thu gọn danh sách'
                        : `Xem tất cả (${atRiskStudents.length})`}
                    </button>
                  )}
                  {recentAlerts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRecentAlertsExpanded((prev) => !prev)}
                      className="min-h-[36px] rounded-md border border-amber-400 bg-white px-3 py-1 text-xs font-medium text-amber-950 hover:bg-amber-100"
                    >
                      {recentAlertsExpanded
                        ? 'Ẩn lịch sử cảnh báo'
                        : `Lịch sử cảnh báo (${recentAlerts.length})`}
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-2">
                {visibleAtRiskStudents.map((item) => {
                  const classNames = extractAtRiskClassNames(item);
                  return (
                    <div
                      key={item.studentId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-white px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {item.fullName}
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            {item.studentCode}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Lớp:{' '}
                          {classNames.length > 0
                            ? classNames.join(', ')
                            : 'Chưa xếp lớp'}
                          {' · '}Vắng gần nhất:{' '}
                          <span className="tabular-nums font-medium text-slate-700">
                            {item.lastAbsentDate
                              ? formatDateVn(item.lastAbsentDate)
                              : 'Chưa rõ'}
                          </span>
                        </p>
                        {item.guardianPhone && (
                          <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                            Phụ huynh:{' '}
                            {item.guardianName
                              ? `${cleanPersonDisplayName(item.guardianName)} · `
                              : ''}
                            {item.guardianPhone}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-red-700">
                          Vắng {item.consecutiveAbsenceCount} buổi liên tiếp
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openStudentHistory({
                              studentId: item.studentId,
                              fullName: item.fullName,
                              studentCode: item.studentCode,
                            })
                          }
                          className="min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
                        >
                          Lịch sử
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {atRiskStudents.length === 0 && recentAlerts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Không có học viên nào đang vượt ngưỡng vắng liên tiếp
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Ngưỡng hiện tại: {alerts.threshold} buổi (
                  {formatAbsenceCountModeVn(alerts.countMode)}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRecentAlertsExpanded((prev) => !prev)}
                className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {recentAlertsExpanded
                  ? 'Ẩn lịch sử cảnh báo'
                  : `Lịch sử cảnh báo gần đây (${recentAlerts.length})`}
              </button>
            </div>
          )}

          {recentAlertsExpanded && recentAlerts.length > 0 && (
            <div
              className={`${
                atRiskStudents.length > 0
                  ? 'mt-3 border-t border-amber-200 pt-3'
                  : 'mt-3 border-t border-slate-200 pt-3'
              }`}
            >
              <p className="text-xs font-semibold text-slate-700">
                Lịch sử kích hoạt cảnh báo gần đây
              </p>
              <ul className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200 bg-white text-xs">
                {recentAlerts.slice(0, 6).map((log) => {
                  const streakCount =
                    typeof log.details?.streakCount === 'number'
                      ? log.details.streakCount
                      : null;
                  const threshold =
                    typeof log.details?.threshold === 'number'
                      ? log.details.threshold
                      : alerts.threshold;
                  const actorDisplay = log.actorName
                    ? cleanPersonDisplayName(log.actorName)
                    : 'Hệ thống';

                  return (
                    <li
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-900">
                          {log.studentName || 'Học viên'}
                        </span>
                        {log.studentCode && (
                          <span className="ml-1.5 font-mono text-slate-500">
                            {log.studentCode}
                          </span>
                        )}
                        <span className="ml-1.5 text-slate-600">
                          {streakCount !== null
                            ? `· Vắng ${streakCount}/${threshold} buổi liên tiếp`
                            : '· Đạt ngưỡng cảnh báo vắng'}
                        </span>
                      </div>
                      <span className="shrink-0 tabular-nums text-slate-500">
                        {actorDisplay} · {formatDateTimeVn(log.createdAt)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Thanh chọn lớp, chọn buổi nhanh & bộ lọc ngày */}
      <section className="rounded-lg border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-4">
            <label
              htmlFor="attendance-class-filter"
              className="block text-xs font-semibold text-slate-600"
            >
              Lớp học
            </label>
            <select
              id="attendance-class-filter"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
            >
              <option value="">Tất cả lớp học</option>
              {classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.code})
                </option>
              ))}
            </select>
          </div>

          {/* Chọn nhanh buổi học trên màn hình hẹp / mobile / tablet (< lg) */}
          <div className="lg:hidden">
            <label
              htmlFor="attendance-session-quick-select"
              className="block text-xs font-semibold text-slate-600"
            >
              Buổi học đang chấm ({sessions.length})
            </label>
            <select
              id="attendance-session-quick-select"
              value={selectedSessionId ?? ''}
              disabled={loadingList || sessions.length === 0}
              onChange={(e) => {
                if (e.target.value) handleSelectSession(e.target.value, false);
              }}
              className="mt-1 min-h-[42px] w-full rounded-md border border-[#0F2942]/40 bg-[#EEF4F9]/40 px-3 text-sm font-medium text-slate-900 focus:border-[#0F2942] focus:outline-none disabled:opacity-60"
            >
              {sessions.length === 0 ? (
                <option value="">Chưa có buổi học</option>
              ) : (
                sessions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {formatSessionDateWithWeekdayVn(item.sessionDate)} ·{' '}
                    {item.startTime}–{item.endTime} — {item.trainingClass.name} (
                    {item.markedCount}/{item.enrolledCount})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Nút bật/tắt lọc ngày & trạng thái trên màn hình nhỏ (< lg) */}
          <div className="flex items-center gap-2 sm:col-span-2 lg:hidden">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              aria-expanded={showAdvancedFilters}
              className="min-h-[38px] flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              {showAdvancedFilters
                ? 'Ẩn lọc ngày & trạng thái ▲'
                : `Lọc ngày (${fromDate ? formatDateVn(fromDate) : '…'} – ${toDate ? formatDateVn(toDate) : '…'}) & trạng thái ▼`}
            </button>
            <button
              type="button"
              onClick={() => void loadSessionsAndAlerts()}
              disabled={loadingList}
              className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {loadingList ? 'Đang tải...' : 'Làm mới'}
            </button>
          </div>

          <div
            className={`${showAdvancedFilters ? 'block' : 'hidden'} lg:col-span-2 lg:block`}
          >
            <label
              htmlFor="attendance-from-date"
              className="block text-xs font-semibold text-slate-600"
            >
              Từ ngày
            </label>
            <input
              id="attendance-from-date"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
            />
          </div>

          <div
            className={`${showAdvancedFilters ? 'block' : 'hidden'} lg:col-span-2 lg:block`}
          >
            <label
              htmlFor="attendance-to-date"
              className="block text-xs font-semibold text-slate-600"
            >
              Đến ngày
            </label>
            <input
              id="attendance-to-date"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-[#0F2942] focus:outline-none"
            />
          </div>

          <div
            className={`${showAdvancedFilters ? 'block' : 'hidden'} lg:col-span-2 lg:block`}
          >
            <label
              htmlFor="attendance-status-filter"
              className="block text-xs font-semibold text-slate-600"
            >
              Trạng thái buổi
            </label>
            <select
              id="attendance-status-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as SessionStatus | '')
              }
              className="mt-1 min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#0F2942] focus:outline-none"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="scheduled">Chưa điểm danh</option>
              <option value="completed">Đã điểm danh</option>
              <option value="cancelled_by_club">CLB hủy buổi</option>
            </select>
          </div>

          <div className="hidden lg:col-span-2 lg:block">
            <button
              type="button"
              onClick={() => void loadSessionsAndAlerts()}
              disabled={loadingList}
              className="min-h-[42px] w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {loadingList ? 'Đang tải...' : 'Làm mới'}
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Bố cục 2 cột trên desktop; trên màn hình hẹp (< lg) đưa Bảng điểm danh học viên lên TRÊN ĐẦU */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Cột trái trên desktop / bên dưới trên màn hình hẹp: Danh sách buổi học */}
        <section
          aria-label="Danh sách buổi học"
          className="order-2 min-w-0 rounded-lg border border-slate-200 bg-white lg:order-1 lg:col-span-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Danh sách buổi học
              </h2>
              <p className="text-xs tabular-nums text-slate-500">
                {loadingList ? 'Đang cập nhật...' : `${sessions.length} buổi học`}
              </p>
            </div>
            {canManage && classFilter && sessions.length > 0 && (
              <button
                type="button"
                onClick={() => void handleGenerateUpcomingSessions()}
                disabled={generatingSessions}
                className="min-h-[36px] rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-50 disabled:opacity-50"
              >
                {generatingSessions ? 'Đang sinh...' : '+ Sinh 14 ngày tới'}
              </button>
            )}
          </div>

          {loadingList ? (
            <div className="space-y-2 p-4">
              <div className="h-16 animate-pulse rounded-md bg-slate-100" />
              <div className="h-16 animate-pulse rounded-md bg-slate-100" />
              <div className="h-16 animate-pulse rounded-md bg-slate-100" />
              <p className="pt-1 text-center text-xs text-slate-500">
                Đang tải danh sách buổi học...
              </p>
            </div>
          ) : sessions.length === 0 ? (
            <div className="space-y-3 p-5 text-center">
              <p className="text-sm font-medium text-slate-800">
                Chưa có buổi học nào trong khoảng ngày đã chọn
              </p>
              <p className="text-xs leading-5 text-slate-500">
                Hãy mở rộng bộ lọc ngày hoặc vào mục Lớp tập &amp; Lịch để tạo lịch học
                và sinh buổi học tự động.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                {canManage && classFilter && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateUpcomingSessions()}
                    disabled={generatingSessions}
                    className="min-h-[44px] w-full rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                  >
                    {generatingSessions
                      ? 'Đang sinh buổi học...'
                      : `Sinh buổi 14 ngày tới${selectedClassName ? ` (${selectedClassName})` : ''}`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onNavigateClasses}
                  className="min-h-[44px] w-full rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Mở Lớp tập &amp; Lịch
                </button>
              </div>
            </div>
          ) : (
            <div className="max-h-[680px] divide-y divide-slate-100 overflow-y-auto">
              {sessions.map((item) => {
                const isSelected = item.id === selectedSessionId;
                const isToday = isSessionTodayVn(item.sessionDate);
                const mainInstructor = formatInstructorLabel(item.instructorName);
                const subInstructor = item.substituteInstructorName
                  ? formatInstructorLabel(item.substituteInstructorName)
                  : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSession(item.id, true)}
                    aria-pressed={isSelected}
                    className={`min-h-[44px] w-full border-l-[3px] px-4 py-3 text-left transition ${
                      isSelected
                        ? 'border-[#0F2942] bg-[#EEF4F9]'
                        : 'border-transparent bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                          style={{ backgroundColor: item.trainingClass.colorHex }}
                          aria-hidden="true"
                        />
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {item.trainingClass.name}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded border px-2 py-0.5 text-[11px] font-medium ${SESSION_BADGE_STYLES[item.status]}`}
                      >
                        {formatSessionStatusVn(item.status)}
                      </span>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-700">
                      <span className="font-medium">
                        {formatSessionDateWithWeekdayVn(item.sessionDate)}
                      </span>
                      {isToday && (
                        <span className="rounded bg-[#0F2942] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Hôm nay
                        </span>
                      )}
                      <span className="text-slate-500">
                        {item.startTime}–{item.endTime}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate">
                        {subInstructor
                          ? `Dạy thay: ${subInstructor} (chính: ${mainInstructor})`
                          : `HLV: ${mainInstructor}`}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                        {item.markedCount}/{item.enrolledCount} đã chấm
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Cột phải trên desktop / HIỆN NGAY TRÊN ĐẦU ở màn hình hẹp & điện thoại: Bảng chấm điểm danh */}
        <section
          ref={rosterSectionRef}
          aria-label="Bảng chấm điểm danh buổi học"
          className="order-1 min-w-0 scroll-mt-16 rounded-lg border border-slate-200 bg-white lg:order-2 lg:col-span-8"
        >
          {loadingDetail ? (
            <div className="space-y-3 p-6">
              <div className="h-6 w-56 animate-pulse rounded bg-slate-100" />
              <div className="h-20 animate-pulse rounded-md bg-slate-100" />
              <div className="h-20 animate-pulse rounded-md bg-slate-100" />
              <p className="text-sm text-slate-500">
                Đang tải danh sách học viên của buổi học...
              </p>
            </div>
          ) : !sessionDetail ? (
            <div className="p-8 text-center">
              {detailError ? (
                <div
                  role="alert"
                  className="mx-auto max-w-md rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {detailError}
                </div>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-800">
                    Chưa chọn buổi học để điểm danh
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Chọn một buổi học ở danh sách bên cạnh để bắt đầu chấm điểm danh nhanh.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Header buổi học đang chọn */}
              <div className="border-b border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full border border-slate-300"
                        style={{ backgroundColor: sessionDetail.session.colorHex }}
                        aria-hidden="true"
                      />
                      <h2 className="text-base font-semibold text-slate-900">
                        {sessionDetail.session.className}
                      </h2>
                      <span className="font-mono text-xs text-slate-500">
                        {sessionDetail.session.classCode}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {sessionDetail.session.branch.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs tabular-nums text-slate-600">
                      {formatSessionDateWithWeekdayVn(
                        sessionDetail.session.sessionDate,
                      )}{' '}
                      · {sessionDetail.session.startTime}–
                      {sessionDetail.session.endTime} ·{' '}
                      {sessionDetail.session.substituteInstructorName
                        ? `HLV dạy thay: ${formatInstructorLabel(sessionDetail.session.substituteInstructorName)} (HLV chính: ${formatInstructorLabel(sessionDetail.session.instructorName)})`
                        : `HLV: ${formatInstructorLabel(sessionDetail.session.instructorName)}`}
                    </p>
                  </div>
                  <span
                    className={`rounded border px-2.5 py-1 text-xs font-semibold ${SESSION_BADGE_STYLES[sessionDetail.session.status]}`}
                  >
                    {formatSessionStatusVn(sessionDetail.session.status)}
                  </span>
                </div>

                {/* Cảnh báo nếu buổi học bị hủy */}
                {isSelectedSessionCancelled && (
                  <div
                    role="status"
                    className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                  >
                    Buổi học này đã được CLB hủy nên bảng điểm danh đã bị khóa và không
                    thể chỉnh sửa.
                  </div>
                )}

                {/* Thông báo khóa sửa cho HLV đối với buổi ngày cũ (CR-03) */}
                {isEditWindowExpired && (
                  <div
                    role="status"
                    className="mt-3 rounded-md border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
                  >
                    {sessionDetail.session.editLockedReason ||
                      'Buổi học đã qua ngày diễn ra. Chỉ Chủ CLB mới có quyền chỉnh sửa hoặc điểm danh bù.'}
                  </div>
                )}

                {/* Lỗi khi thao tác bảng điểm danh */}
                {detailError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                  >
                    {detailError}
                  </div>
                )}

                {/* Banner cảnh báo vừa kích hoạt sau khi lưu */}
                {triggeredAlertsBanner.length > 0 && (
                  <div
                    role="alert"
                    className="mt-3 rounded-md border border-red-300 bg-red-50 p-3.5 text-sm text-red-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">
                          Đã kích hoạt cảnh báo vắng liên tiếp cho{' '}
                          {triggeredAlertsBanner.length} học viên
                        </p>
                        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs">
                          {triggeredAlertsBanner.map((alertItem) => (
                            <li key={alertItem.dedupeKey}>
                              <span className="font-semibold">
                                {alertItem.fullName}
                              </span>{' '}
                              ({alertItem.studentCode}): đã vắng liên tiếp{' '}
                              <span className="font-semibold tabular-nums">
                                {alertItem.consecutiveAbsenceCount}
                              </span>{' '}
                              buổi (ngưỡng cảnh báo: {alertItem.threshold} buổi).
                            </li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTriggeredAlertsBanner([])}
                        aria-label="Đóng cảnh báo vừa kích hoạt"
                        className="shrink-0 rounded px-2 py-1 text-xs font-semibold text-red-800 hover:bg-red-100"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {/* Thanh công cụ chấm nhanh */}
                {canEditSession && sessionDetail.roster.length > 0 && (
                  <div className="mt-4 space-y-3 rounded-md border border-slate-200 bg-[#F4F6F8] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleMarkAllPresent}
                        disabled={saving || Boolean(lateCheckingStudentId)}
                        className="min-h-[44px] rounded-md border border-[#0F2942] bg-white px-4 py-2 text-sm font-semibold text-[#0F2942] hover:bg-[#EEF4F9] disabled:opacity-50"
                      >
                        Đánh dấu tất cả Có mặt
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSaveAttendance()}
                        disabled={
                          saving ||
                          Boolean(lateCheckingStudentId) ||
                          draftSummary.markedCount === 0
                        }
                        className="min-h-[44px] rounded-md bg-[#0F2942] px-5 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50"
                      >
                        {saving
                          ? 'Đang lưu điểm danh...'
                          : `Lưu điểm danh (${draftSummary.markedCount}/${draftSummary.totalStudents})`}
                      </button>
                    </div>

                    {/* Bộ lọc nhanh danh sách đứng lớp (CR-03) */}
                    <div
                      role="tablist"
                      aria-label="Lọc danh sách điểm danh theo trạng thái"
                      className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums"
                    >
                      {(
                        [
                          {
                            key: 'all' as RosterFilterTab,
                            label: `Tất cả (${draftSummary.totalStudents})`,
                            highlight: false,
                          },
                          {
                            key: 'unmarked' as RosterFilterTab,
                            label: `Chưa chấm (${draftSummary.unmarkedCount})`,
                            highlight: false,
                          },
                          {
                            key: 'absent' as RosterFilterTab,
                            label: `Đang vắng (${absentTotalCount})`,
                            highlight: absentTotalCount > 0,
                          },
                          {
                            key: 'late' as RosterFilterTab,
                            label: `Đi muộn (${draftSummary.lateCount})`,
                            highlight: false,
                          },
                          {
                            key: 'present' as RosterFilterTab,
                            label: `Có mặt (${draftSummary.presentCount})`,
                            highlight: false,
                          },
                        ]
                      ).map((tab) => {
                        const active = rosterFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setRosterFilter(tab.key)}
                            className={`min-h-[36px] rounded-md border px-2.5 py-1 font-medium transition ${
                              active
                                ? 'border-[#0F2942] bg-[#0F2942] text-white'
                                : tab.highlight
                                  ? 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Thanh tiêu đề & tìm kiếm nhanh cố định phía trên khung cuộn */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Danh sách học viên lớp này ({sessionDetail.roster.length} học viên)
                  </h3>
                  <span className="text-xs tabular-nums text-slate-500">
                    {!hasActiveRosterFilter
                      ? `Đã chấm ${draftSummary.markedCount}/${draftSummary.totalStudents}`
                      : `Hiển thị ${filteredRoster.length}/${sessionDetail.roster.length} học viên`}
                  </span>
                </div>

                {sessionDetail.roster.length > 0 && (
                  <div className="relative w-full sm:w-64">
                    <label
                      htmlFor="attendance-roster-search"
                      className="sr-only"
                    >
                      Tìm học viên theo tên hoặc mã võ sinh
                    </label>
                    <input
                      id="attendance-roster-search"
                      type="text"
                      value={rosterSearch}
                      onChange={(e) => setRosterSearch(e.target.value)}
                      placeholder="Tìm tên hoặc mã võ sinh..."
                      className="min-h-[36px] w-full rounded-md border border-slate-300 bg-white py-1.5 pl-3 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0F2942] focus:outline-none"
                    />
                    {rosterSearch.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setRosterSearch('')}
                        aria-label="Xóa từ khóa tìm kiếm"
                        className="absolute inset-y-0 right-1 my-auto flex h-7 w-7 items-center justify-center rounded text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
              </div>

              {sessionDetail.roster.length === 0 ? (
                <div className="space-y-3 p-8 text-center">
                  <p className="text-sm font-semibold text-slate-800">
                    Lớp học chưa có học viên đang theo học
                  </p>
                  <p className="text-xs text-slate-500">
                    Ghi danh học viên vào lớp trong mục Lớp tập &amp; Lịch để bắt đầu
                    điểm danh.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateClasses}
                    className="min-h-[44px] rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Mở Lớp tập &amp; Lịch
                  </button>
                </div>
              ) : filteredRoster.length === 0 ? (
                <div className="space-y-2 p-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    {rosterSearch.trim()
                      ? `Không tìm thấy học viên khớp với "${rosterSearch.trim()}"${rosterFilter !== 'all' ? ' trong nhóm lọc hiện tại' : ''}.`
                      : 'Không có học viên nào thuộc nhóm lọc hiện tại.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRosterFilter('all');
                      setRosterSearch('');
                    }}
                    className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
                  >
                    Hiển thị tất cả học viên ({sessionDetail.roster.length})
                  </button>
                </div>
              ) : (
                <div
                  data-testid="attendance-roster-scroll-container"
                  tabIndex={0}
                  aria-label="Danh sách học viên có thể cuộn"
                  className="max-h-[min(56vh,460px)] overflow-y-auto overflow-x-auto overscroll-y-contain focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F2942] lg:max-h-[min(60vh,520px)]"
                >
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-50 shadow-[inset_0_-1px_0_0_#e2e8f0]">
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="w-10 bg-slate-50 px-2.5 py-2 text-center">
                          STT
                        </th>
                        <th className="min-w-[165px] bg-slate-50 px-2.5 py-2">
                          Học viên
                        </th>
                        <th className="min-w-[292px] bg-slate-50 px-2.5 py-2">
                          Tích điểm danh
                        </th>
                        <th className="min-w-[135px] bg-slate-50 px-2.5 py-2">
                          Ghi chú
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {filteredRoster.map((student, index) => {
                        const draft = drafts[student.studentId] ?? {
                          status: null,
                          trainingNote: '',
                        };
                        const isAtRisk =
                          student.isAlertTriggered ||
                          student.consecutiveAbsenceCount >= activeThreshold;
                        const noteInputId = `training-note-${student.studentId}`;
                        const savedStatus = student.attendance?.status ?? null;
                        const canLateCheckInNow =
                          canEditSession &&
                          (savedStatus === 'absent_unexcused' ||
                            savedStatus === 'absent_excused');
                        const checkedInTimeLabel =
                          savedStatus === 'late'
                            ? formatTimeVn(student.attendance?.checkedInAt)
                            : null;
                        const isBusyRow =
                          saving || Boolean(lateCheckingStudentId);

                        return (
                          <tr
                            key={student.studentId}
                            className={`align-top transition ${
                              isAtRisk
                                ? 'bg-red-50/35 hover:bg-red-50/50'
                                : 'hover:bg-slate-50/60'
                            }`}
                          >
                            {/* Cột 1: STT */}
                            <td className="px-2.5 py-2.5 text-center text-xs font-semibold tabular-nums text-slate-500">
                              {index + 1}
                            </td>

                            {/* Cột 2: Học viên */}
                            <td className="px-2.5 py-2.5">
                              <div className="font-semibold leading-snug text-slate-900">
                                {student.fullName}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                <span className="font-mono text-[11px] text-slate-500">
                                  {student.studentCode}
                                </span>
                                {student.currentBelt && (
                                  <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] leading-tight text-slate-700">
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full border border-slate-300"
                                      style={{
                                        backgroundColor: student.currentBelt.colorHex,
                                      }}
                                      aria-hidden="true"
                                    />
                                    <span>{student.currentBelt.name}</span>
                                  </span>
                                )}
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {checkedInTimeLabel && (
                                  <span className="inline-flex items-center rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-amber-900">
                                    Đã điểm danh bù lúc {checkedInTimeLabel}
                                  </span>
                                )}
                                {student.studentStatus !== 'active' && (
                                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                    {STUDENT_STATUS_LABELS[student.studentStatus] ||
                                      student.studentStatus}
                                  </span>
                                )}
                                {student.consecutiveAbsenceCount > 0 && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                      isAtRisk
                                        ? 'border-red-300 bg-red-50 text-red-700'
                                        : 'border-amber-200 bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    <span aria-hidden="true">
                                      {isAtRisk ? '▲' : '●'}
                                    </span>
                                    {isAtRisk
                                      ? `Vắng ${student.consecutiveAbsenceCount} buổi liên tiếp`
                                      : `Đã vắng ${student.consecutiveAbsenceCount} buổi`}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    openStudentHistory({
                                      studentId: student.studentId,
                                      fullName: student.fullName,
                                      studentCode: student.studentCode,
                                    })
                                  }
                                  className="text-xs font-medium text-[#0F2942] hover:underline"
                                >
                                  Xem lịch sử
                                </button>
                              </div>
                            </td>

                            {/* Cột 3: Tích điểm danh */}
                            <td className="px-2.5 py-2.5">
                              <div
                                role="group"
                                aria-label={`Trạng thái điểm danh của ${student.fullName}`}
                                className="grid grid-cols-2 gap-1.5"
                              >
                                {COACH_STATUS_ORDER.map((statusOption) => {
                                  const isSelected = draft.status === statusOption;
                                  return (
                                    <button
                                      key={statusOption}
                                      type="button"
                                      disabled={!canEditSession || isBusyRow}
                                      aria-pressed={isSelected}
                                      onClick={() =>
                                        handleStatusChange(
                                          student.studentId,
                                          statusOption,
                                        )
                                      }
                                      className={`flex min-h-[36px] items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-xs transition disabled:cursor-not-allowed disabled:opacity-60 ${
                                        isSelected
                                          ? STATUS_BUTTON_SELECTED_STYLES[statusOption]
                                          : 'border-slate-300 bg-white font-medium text-slate-700 hover:bg-slate-50'
                                      }`}
                                    >
                                      {isSelected && (
                                        <svg
                                          className="h-3.5 w-3.5 shrink-0"
                                          fill="none"
                                          viewBox="0 0 24 24"
                                          stroke="currentColor"
                                          strokeWidth={2.5}
                                          aria-hidden="true"
                                        >
                                          <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M5 13l4 4L19 7"
                                          />
                                        </svg>
                                      )}
                                      <span className="truncate">
                                        {ATTENDANCE_STATUS_LABELS[statusOption]}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>

                              {canLateCheckInNow && (
                                <button
                                  type="button"
                                  disabled={isBusyRow}
                                  onClick={() =>
                                    void handleLateCheckIn({
                                      studentId: student.studentId,
                                      fullName: student.fullName,
                                    })
                                  }
                                  className="mt-1.5 min-h-[36px] w-full rounded-md border border-amber-600 bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                                >
                                  {lateCheckingStudentId === student.studentId
                                    ? 'Đang điểm danh bù...'
                                    : 'Điểm danh bù (Đi trễ)'}
                                </button>
                              )}
                            </td>

                            {/* Cột 4: Ghi chú */}
                            <td className="px-2.5 py-2.5">
                              <label htmlFor={noteInputId} className="sr-only">
                                Ghi chú luyện tập cho {student.fullName}
                              </label>
                              <input
                                id={noteInputId}
                                type="text"
                                maxLength={500}
                                disabled={!canEditSession || isBusyRow}
                                value={draft.trainingNote}
                                onChange={(e) =>
                                  handleNoteChange(student.studentId, e.target.value)
                                }
                                placeholder={
                                  draft.status === 'absent_excused'
                                    ? 'Lý do xin phép...'
                                    : 'Ghi chú / lý do...'
                                }
                                className="min-h-[36px] w-full rounded-md border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0F2942] focus:bg-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Thanh footer cố định ngoài khung cuộn */}
              {canEditSession && sessionDetail.roster.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-[#F4F6F8] px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-600">
                    <span>
                      Đã chọn trạng thái cho{' '}
                      <span className="font-semibold text-slate-900">
                        {draftSummary.markedCount}/{draftSummary.totalStudents}
                      </span>{' '}
                      học viên
                    </span>
                    {filteredRoster.length > 5 && (
                      <span className="text-slate-500">
                        · Cuộn trong khung để xem hết {filteredRoster.length} học viên
                      </span>
                    )}
                  </div>
                  {filteredRoster.length > 4 && (
                    <button
                      type="button"
                      onClick={() => void handleSaveAttendance()}
                      disabled={
                        saving ||
                        Boolean(lateCheckingStudentId) ||
                        draftSummary.markedCount === 0
                      }
                      className="min-h-[42px] rounded-md bg-[#0F2942] px-5 py-2 text-sm font-semibold text-white hover:bg-[#163A5C] disabled:opacity-50"
                    >
                      {saving ? 'Đang lưu điểm danh...' : 'Lưu điểm danh'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Modal xem lịch sử điểm danh học viên */}
      {historyStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-attendance-history-title"
          onClick={() => setHistoryStudent(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3
                  id="student-attendance-history-title"
                  className="text-sm font-semibold text-slate-900"
                >
                  Lịch sử chuyên cần — {historyStudent.fullName}
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {historyStudent.studentCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudent(null)}
                aria-label="Đóng lịch sử điểm danh"
                className="min-h-[40px] min-w-[40px] rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {historyLoading ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Đang tải lịch sử điểm danh...
                </p>
              ) : historyError ? (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {historyError}
                </div>
              ) : !historyData ? null : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">Có mặt</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-700">
                        {historyData.summary.present}
                      </p>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">Đi muộn</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-amber-700">
                        {historyData.summary.late}
                      </p>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">Vắng có phép</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-sky-700">
                        {historyData.summary.absentExcused}
                      </p>
                    </div>
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                      <p className="text-[11px] text-slate-500">Vắng không phép</p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-red-700">
                        {historyData.summary.absentUnexcused}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs tabular-nums text-slate-600">
                    Tổng đã chấm:{' '}
                    <span className="font-semibold text-slate-900">
                      {historyData.summary.totalMarked} buổi
                    </span>
                    {' · '}Tỷ lệ chuyên cần:{' '}
                    <span className="font-semibold text-slate-900">
                      {historyData.summary.attendanceRatePercent}%
                    </span>
                    {' · '}Chuỗi vắng liên tiếp hiện tại:{' '}
                    <span
                      className={`font-semibold ${
                        historyData.summary.currentAbsenceStreak >=
                        historyData.summary.alertThreshold
                          ? 'text-red-700'
                          : 'text-slate-900'
                      }`}
                    >
                      {historyData.summary.currentAbsenceStreak} buổi
                    </span>
                  </p>

                  {historyData.items.length === 0 ? (
                    <p className="py-4 text-center text-sm text-slate-500">
                      Học viên chưa có bản ghi điểm danh nào.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                      {historyData.items.map((record) => (
                        <div
                          key={record.id}
                          className="flex flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                                style={{
                                  backgroundColor: record.session.colorHex,
                                }}
                                aria-hidden="true"
                              />
                              <p className="font-medium text-slate-900">
                                {record.session.className || 'Lớp học'}
                              </p>
                              <span className="font-mono text-xs text-slate-500">
                                {record.session.classCode}
                              </span>
                              {record.session.status === 'cancelled_by_club' && (
                                <span className="rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                                  CLB hủy buổi
                                </span>
                              )}
                            </div>
                            <p className="text-xs tabular-nums text-slate-500">
                              {formatSessionDateWithWeekdayVn(
                                record.session.sessionDate,
                              )}{' '}
                              · {record.session.startTime}–
                              {record.session.endTime}
                              {record.status === 'late' &&
                                formatTimeVn(record.checkedInAt) && (
                                  <span className="ml-1.5 font-medium text-amber-800">
                                    · Vào sân lúc {formatTimeVn(record.checkedInAt)}
                                  </span>
                                )}
                            </p>
                            {record.trainingNote && (
                              <p className="mt-1 text-xs text-slate-600">
                                Ghi chú: {record.trainingNote}
                              </p>
                            )}
                          </div>
                          <span
                            className={`shrink-0 rounded border px-2 py-0.5 text-xs font-medium ${HISTORY_STATUS_BADGE_STYLES[record.status]}`}
                          >
                            {formatAttendanceStatusVn(record.status)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {historyData.pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-600">
                      <span className="tabular-nums">
                        Trang {historyData.pagination.page}/
                        {historyData.pagination.totalPages} · Tổng{' '}
                        {historyData.pagination.total} buổi
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={historyPage <= 1 || historyLoading}
                          onClick={() =>
                            setHistoryPage((prev) => Math.max(1, prev - 1))
                          }
                          className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang trước
                        </button>
                        <button
                          type="button"
                          disabled={
                            historyPage >= historyData.pagination.totalPages ||
                            historyLoading
                          }
                          onClick={() =>
                            setHistoryPage((prev) =>
                              Math.min(historyData.pagination.totalPages, prev + 1),
                            )
                          }
                          className="min-h-[36px] rounded-md border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Trang sau
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
