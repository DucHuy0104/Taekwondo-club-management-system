'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { formatApiError } from '@/shared/api/client';
import { ConfirmModal } from '@/shared/ui/ConfirmModal';
import { formatDateVn } from '@/shared/utils/format';
import {
  extractVnDateKey,
  getVnDateString,
} from '@/features/attendance/attendance-utils';
import {
  BeltRankOption,
  BranchOption,
  fetchAllStudents,
  fetchStudentCatalog,
  StudentItem,
} from '@/features/students/api';
import {
  ClassSessionItem,
  ClassStatus,
  createClass,
  enrollStudentInClass,
  fetchClasses,
  fetchClassRoster,
  fetchClassSessions,
  fetchInstructors,
  generateClassSessions,
  InstructorItem,
  promoteWaitingListEntry,
  RosterResponse,
  TrainingClassItem,
  transferStudentClass,
  updateClass,
  updateClassSchedules,
  updateClassSession,
} from './api';
import { formatDayOfWeekVn, getCapacitySummary } from './class-utils';
import { InstructorsSubPanel } from './InstructorsSubPanel';

const STUDENT_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ duyệt',
  trial: 'Tập thử',
  active: 'Đang học',
  on_hold: 'Bảo lưu',
  locked: 'Đang khóa',
  archived: 'Đã lưu trữ',
};

const CLASS_COLOR_PRESETS = [
  { hex: '#2563EB', label: 'Xanh dương' },
  { hex: '#16A34A', label: 'Xanh lá' },
  { hex: '#EA580C', label: 'Cam' },
  { hex: '#DC2626', label: 'Đỏ' },
  { hex: '#7C3AED', label: 'Tím' },
  { hex: '#0891B2', label: 'Xanh ngọc' },
] as const;

function cleanDisplayName(name: string): string {
  return name.replace(/\s*\(Dev\)\s*$/i, '').trim();
}

function isActiveInstructor(inst: InstructorItem): boolean {
  return (
    inst.status !== 'inactive' &&
    inst.user.status !== 'inactive' &&
    inst.user.status !== 'locked'
  );
}

function sortSessionsUpcomingFirst(
  list: ClassSessionItem[],
  todayKey: string,
): ClassSessionItem[] {
  const upcoming: ClassSessionItem[] = [];
  const past: ClassSessionItem[] = [];
  for (const ses of list) {
    if (extractVnDateKey(ses.sessionDate) >= todayKey) {
      upcoming.push(ses);
    } else {
      past.push(ses);
    }
  }
  upcoming.sort((a, b) => {
    const dCmp = extractVnDateKey(a.sessionDate).localeCompare(
      extractVnDateKey(b.sessionDate),
    );
    return dCmp !== 0 ? dCmp : a.startTime.localeCompare(b.startTime);
  });
  past.sort((a, b) => {
    const dCmp = extractVnDateKey(b.sessionDate).localeCompare(
      extractVnDateKey(a.sessionDate),
    );
    return dCmp !== 0 ? dCmp : b.startTime.localeCompare(a.startTime);
  });
  return [...upcoming, ...past];
}

interface ClassesPanelProps {
  canManage: boolean;
}

interface ScheduleDraft {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomName: string;
  instructorId: string;
}

const CLASS_STATUS_LABELS: Record<ClassStatus, string> = {
  open: 'Đang mở',
  active: 'Đang hoạt động',
  paused: 'Tạm dừng',
  closed: 'Đã đóng',
};

const SESSION_STATUS_LABELS: Record<ClassSessionItem['status'], string> = {
  scheduled: 'Chưa điểm danh',
  completed: 'Đã điểm danh',
  cancelled_by_club: 'CLB hủy buổi',
};

export function ClassesPanel({ canManage }: ClassesPanelProps) {
  const [subTab, setSubTab] = useState<'classes' | 'instructors'>('classes');
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [beltRanks, setBeltRanks] = useState<BeltRankOption[]>([]);
  const [instructors, setInstructors] = useState<InstructorItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [classes, setClasses] = useState<TrainingClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [branchId, setBranchId] = useState('');
  const [className, setClassName] = useState('');
  const [targetGroup, setTargetGroup] = useState('');
  const [isUnlimitedCap, setIsUnlimitedCap] = useState(true);
  const [maxCapacity, setMaxCapacity] = useState('20');
  const [colorHex, setColorHex] = useState('#2563EB');
  const [schedules, setSchedules] = useState<ScheduleDraft[]>([]);

  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [sessions, setSessions] = useState<ClassSessionItem[]>([]);
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [transferTargetByStudent, setTransferTargetByStudent] = useState<Record<string, string>>({});
  const [editCapUnlimited, setEditCapUnlimited] = useState(true);
  const [editCapValue, setEditCapValue] = useState('20');
  const [savingCap, setSavingCap] = useState(false);

  // Edit Class & Weekly Schedules modal state
  const [showEditClassModal, setShowEditClassModal] = useState(false);
  const [editClsName, setEditClsName] = useState('');
  const [editClsTarget, setEditClsTarget] = useState('');
  const [editClsColor, setEditClsColor] = useState('#2563EB');
  const [editClsStatus, setEditClsStatus] = useState<ClassStatus>('active');
  const [editClsUnlimited, setEditClsUnlimited] = useState(true);
  const [editClsMaxCap, setEditClsMaxCap] = useState('20');
  const [editClsSchedules, setEditClsSchedules] = useState<ScheduleDraft[]>([]);
  const [editClassError, setEditClassError] = useState<string | null>(null);
  const [savingClassEdit, setSavingClassEdit] = useState(false);

  // Session substitute & cancel state
  const [subInstructorDraft, setSubInstructorDraft] = useState<
    Record<string, string>
  >({});
  const [busySessionId, setBusySessionId] = useState<string | null>(null);
  const [cancellingSession, setCancellingSession] =
    useState<ClassSessionItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Load static reference options once so changing form fields never re-fetches
  useEffect(() => {
    let active = true;
    Promise.all([fetchStudentCatalog(), fetchInstructors(), fetchAllStudents()])
      .then(([catRes, instRes, stRes]) => {
        if (!active) return;
        setBranches(catRes.branches);
        setBeltRanks(catRes.beltRanks);
        setInstructors(instRes.items);
        setStudents(
          stRes.items.filter(
            (s) => s.status === 'active' || s.status === 'trial' || s.status === 'on_hold',
          ),
        );
        const initialBranchId = catRes.branches[0]?.id ?? '';
        if (initialBranchId) {
          setBranchId((prev) => prev || initialBranchId);
        }
        const defaultInst =
          instRes.items.find(
            (inst) =>
              isActiveInstructor(inst) &&
              (!initialBranchId || inst.branchId === initialBranchId),
          ) ?? instRes.items.find(isActiveInstructor);
        if (defaultInst) {
          setSchedules((prev) =>
            prev.length > 0
              ? prev
              : [
                  {
                    dayOfWeek: 2,
                    startTime: '17:30',
                    endTime: '19:00',
                    roomName: 'Sân tập 1',
                    instructorId: defaultInst.id,
                  },
                ],
          );
        }
      })
      .catch((err) => {
        if (active) {
          setError(formatApiError(err, 'Không thể tải danh mục chi nhánh và huấn luyện viên.'));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const clsRes = await fetchClasses(debouncedSearch || undefined);
      setClasses(clsRes.items);
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải danh sách lớp học.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const loadSelectedClass = useCallback(async (classId: string) => {
    setError(null);
    try {
      const [rosterRes, sessionsRes] = await Promise.all([
        fetchClassRoster(classId),
        fetchClassSessions(classId),
      ]);
      setRoster(rosterRes);
      setSessions(sessionsRes.items);
      const nextSubDraft: Record<string, string> = {};
      for (const s of sessionsRes.items) {
        nextSubDraft[s.id] =
          s.substituteInstructorId ?? s.substituteInstructor?.id ?? '';
      }
      setSubInstructorDraft(nextSubDraft);
      const isUnl = rosterRes.class.maxCapacity <= 0;
      setEditCapUnlimited(isUnl);
      setEditCapValue(isUnl ? '20' : String(rosterRes.class.maxCapacity));
    } catch (err) {
      setError(formatApiError(err, 'Không thể tải chi tiết lớp học.'));
    }
  }, []);

  useEffect(() => {
    if (selectedClassId) {
      void loadSelectedClass(selectedClassId);
    }
  }, [loadSelectedClass, selectedClassId]);

  const createBranchInstructors = useMemo(
    () =>
      instructors.filter(
        (inst) =>
          isActiveInstructor(inst) &&
          (!branchId || inst.branchId === branchId),
      ),
    [instructors, branchId],
  );

  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === selectedClassId) ?? null,
    [classes, selectedClassId],
  );

  const selectedBranchInstructors = useMemo(
    () =>
      instructors.filter(
        (inst) =>
          isActiveInstructor(inst) &&
          (!selectedClassObj || inst.branchId === selectedClassObj.branch.id),
      ),
    [instructors, selectedClassObj],
  );

  const sortedSessions = useMemo(
    () => sortSessionsUpcomingFirst(sessions, getVnDateString()),
    [sessions],
  );

  function addScheduleSlot() {
    const defaultInst = createBranchInstructors[0];
    if (!defaultInst) return;
    setSchedules((prev) => [
      ...prev,
      {
        dayOfWeek: 4,
        startTime: '17:30',
        endTime: '19:00',
        roomName: 'Sân tập 1',
        instructorId: defaultInst.id,
      },
    ]);
  }

  function removeScheduleSlot(index: number) {
    setSchedules((prev) => prev.filter((_, i) => i !== index));
  }

  async function handlePromoteWaiting(entryId: string) {
    if (!selectedClassId) return;
    setError(null);
    setNotice(null);
    try {
      const res = await promoteWaitingListEntry(selectedClassId, entryId);
      setNotice({ type: 'success', text: res.message });
      await Promise.all([loadClasses(), loadSelectedClass(selectedClassId)]);
    } catch (err) {
      setError(formatApiError(err, 'Không thể đưa võ sinh từ danh sách chờ vào lớp.'));
    }
  }

  async function handleCreateClass(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const created = await createClass({
        branchId,
        name: className,
        targetGroup: targetGroup || undefined,
        maxCapacity: isUnlimitedCap ? 0 : Number(maxCapacity),
        colorHex,
        schedules: schedules.filter((s) => Boolean(s.instructorId)),
      });
      setNotice({ type: 'success', text: `Đã tạo lớp học "${created.name}" thành công.` });
      setClassName('');
      setTargetGroup('');
      setShowCreateForm(false);
      await loadClasses();
      setSelectedClassId(created.id);
    } catch (err) {
      setError(formatApiError(err, 'Không thể tạo lớp học.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveCapacity(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedClassId) return;
    setSavingCap(true);
    setError(null);
    setNotice(null);
    try {
      const nextCap = editCapUnlimited ? 0 : Number(editCapValue);
      await updateClass(selectedClassId, { maxCapacity: nextCap });
      setNotice({
        type: 'success',
        text:
          nextCap === 0
            ? 'Đã đổi sức chứa lớp sang Không giới hạn.'
            : `Đã cập nhật sức chứa tối đa của lớp thành ${nextCap} học viên.`,
      });
      await Promise.all([loadClasses(), loadSelectedClass(selectedClassId)]);
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật sức chứa lớp.'));
    } finally {
      setSavingCap(false);
    }
  }

  async function handleEnroll(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedClassId || !enrollStudentId) return;
    setError(null);
    setNotice(null);
    try {
      const res = await enrollStudentInClass(selectedClassId, enrollStudentId);
      setNotice({
        type: res.outcome === 'enrolled' ? 'success' : 'warning',
        text: res.message,
      });
      setEnrollStudentId('');
      await Promise.all([loadClasses(), loadSelectedClass(selectedClassId)]);
    } catch (err) {
      setError(formatApiError(err, 'Ghi danh thất bại.'));
    }
  }

  async function handleTransfer(studentId: string) {
    const toClassId = transferTargetByStudent[studentId];
    if (!selectedClassId || !toClassId) return;
    setError(null);
    setNotice(null);
    try {
      const res = await transferStudentClass({
        studentId,
        fromClassId: selectedClassId,
        toClassId,
        reason: 'Chuyển lớp từ màn hình quản trị',
      });
      setNotice({ type: 'success', text: res.message });
      await Promise.all([loadClasses(), loadSelectedClass(selectedClassId)]);
    } catch (err) {
      setError(formatApiError(err, 'Chuyển lớp thất bại.'));
    }
  }

  async function handleGenerateSessions() {
    if (!selectedClassId) return;
    setError(null);
    setNotice(null);
    // NFR-06: compute date window in Asia/Ho_Chi_Minh (UTC+7)
    const vnNow = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const vnTwoWeeks = new Date(vnNow.getTime() + 14 * 24 * 60 * 60 * 1000);
    const fromDate = vnNow.toISOString().slice(0, 10);
    const toDate = vnTwoWeeks.toISOString().slice(0, 10);
    try {
      const res = await generateClassSessions(selectedClassId, fromDate, toDate);
      setNotice({ type: 'success', text: res.message });
      await loadSelectedClass(selectedClassId);
    } catch (err) {
      setError(formatApiError(err, 'Không thể sinh lịch buổi học.'));
    }
  }

  async function reloadInstructorsAndClasses() {
    const [instRes] = await Promise.all([fetchInstructors(), loadClasses()]);
    setInstructors(instRes.items);
    if (selectedClassId) {
      await loadSelectedClass(selectedClassId);
    }
  }

  function openEditClassModal() {
    const cls = classes.find((c) => c.id === selectedClassId);
    if (!cls) return;
    const branchActiveInsts = instructors.filter(
      (inst) => isActiveInstructor(inst) && inst.branchId === cls.branch.id,
    );
    const branchInstIds = new Set(branchActiveInsts.map((i) => i.id));
    setEditClsName(cls.name);
    setEditClsTarget(cls.targetGroup ?? '');
    setEditClsColor(cls.colorHex);
    setEditClsStatus(cls.status);
    const isUnl = cls.maxCapacity <= 0;
    setEditClsUnlimited(isUnl);
    setEditClsMaxCap(isUnl ? '20' : String(cls.maxCapacity));
    setEditClsSchedules(
      cls.schedules.length > 0
        ? cls.schedules.map((sc) => ({
            dayOfWeek: sc.dayOfWeek,
            startTime: sc.startTime,
            endTime: sc.endTime,
            roomName: sc.roomName ?? '',
            instructorId: branchInstIds.has(sc.instructorId)
              ? sc.instructorId
              : (branchActiveInsts[0]?.id ?? ''),
          }))
        : branchActiveInsts[0]
          ? [
              {
                dayOfWeek: 2,
                startTime: '17:30',
                endTime: '19:00',
                roomName: 'Sân tập 1',
                instructorId: branchActiveInsts[0].id,
              },
            ]
          : [],
    );
    setEditClassError(null);
    setError(null);
    setShowEditClassModal(true);
  }

  async function handleSaveClassAndSchedules(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedClassId || savingClassEdit) return;
    setEditClassError(null);
    setError(null);
    setNotice(null);

    if (!editClsName.trim()) {
      setEditClassError('Tên lớp học không được để trống.');
      return;
    }

    if (editClsSchedules.length < 1) {
      setEditClassError('Lớp học phải có ít nhất 1 ca học trong tuần.');
      return;
    }

    for (const sc of editClsSchedules) {
      if (!sc.instructorId) {
        setEditClassError(
          'Vui lòng chọn Huấn luyện viên đang hoạt động cho tất cả các ca học.',
        );
        return;
      }
      if (!sc.startTime || !sc.endTime || sc.startTime >= sc.endTime) {
        setEditClassError('Giờ kết thúc của mỗi ca học phải sau giờ bắt đầu.');
        return;
      }
    }

    const validSchedules = editClsSchedules.map((s) => ({
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      instructorId: s.instructorId,
      roomName: s.roomName.trim() || undefined,
    }));

    setSavingClassEdit(true);
    try {
      await updateClass(selectedClassId, {
        name: editClsName.trim(),
        targetGroup: editClsTarget.trim() || undefined,
        colorHex: editClsColor,
        maxCapacity: editClsUnlimited ? 0 : Number(editClsMaxCap),
        status: editClsStatus,
      });
      await updateClassSchedules(selectedClassId, validSchedules);
      setNotice({
        type: 'success',
        text: 'Đã cập nhật thông tin lớp và lịch học tuần thành công.',
      });
      setShowEditClassModal(false);
      await Promise.all([loadClasses(), loadSelectedClass(selectedClassId)]);
    } catch (err) {
      const msg = formatApiError(
        err,
        'Không thể cập nhật thông tin lớp và lịch tuần.',
      );
      setEditClassError(msg);
      setError(msg);
    } finally {
      setSavingClassEdit(false);
    }
  }

  async function handleSaveSubstituteInstructor(sessionId: string) {
    if (!selectedClassId || busySessionId) return;
    setBusySessionId(sessionId);
    setError(null);
    setNotice(null);
    try {
      const nextSubId = subInstructorDraft[sessionId] || null;
      await updateClassSession(sessionId, {
        substituteInstructorId: nextSubId,
      });
      setNotice({
        type: 'success',
        text: nextSubId
          ? 'Đã cập nhật Huấn luyện viên dạy thay cho buổi học.'
          : 'Đã gỡ Huấn luyện viên dạy thay (quay về HLV chính).',
      });
      await loadSelectedClass(selectedClassId);
    } catch (err) {
      setError(formatApiError(err, 'Không thể cập nhật HLV dạy thay.'));
    } finally {
      setBusySessionId(null);
    }
  }

  async function confirmCancelSession() {
    if (!cancellingSession || !selectedClassId || busySessionId) return;
    setBusySessionId(cancellingSession.id);
    setError(null);
    setNotice(null);
    try {
      await updateClassSession(cancellingSession.id, {
        status: 'cancelled_by_club',
      });
      setNotice({
        type: 'success',
        text: `Đã hủy buổi học ngày ${formatDateVn(cancellingSession.sessionDate)} (${cancellingSession.startTime}–${cancellingSession.endTime}) do CLB.`,
      });
      setCancellingSession(null);
      await loadSelectedClass(selectedClassId);
    } catch (err) {
      setError(formatApiError(err, 'Không thể hủy buổi học.'));
    } finally {
      setBusySessionId(null);
    }
  }

  return (
    <div className="space-y-5">
      {canManage && (
        <div
          role="tablist"
          aria-label="Phân mục lớp tập và huấn luyện viên"
          className="flex flex-wrap gap-1 border-b border-slate-200 pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'classes'}
            onClick={() => setSubTab('classes')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              subTab === 'classes'
                ? 'bg-[#0F2942] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Lớp học &amp; Buổi tập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'instructors'}
            onClick={() => setSubTab('instructors')}
            className={`min-h-[38px] rounded-md px-3.5 py-1.5 text-sm font-medium transition ${
              subTab === 'instructors'
                ? 'bg-[#0F2942] text-white'
                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Đội ngũ HLV ({instructors.length})
          </button>
        </div>
      )}

      {canManage && subTab === 'instructors' ? (
        <InstructorsSubPanel
          instructors={instructors}
          branches={branches}
          beltRanks={beltRanks}
          onChanged={reloadInstructorsAndClasses}
        />
      ) : (
        <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm lớp học theo tên, mã lớp, đối tượng..."
          className="min-h-[44px] w-72 rounded-lg border border-slate-300 px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
        />
        {canManage && (
          <button
            type="button"
            onClick={() => setShowCreateForm((prev) => !prev)}
            className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
          >
            {showCreateForm ? 'Đóng biểu mẫu' : '+ Tạo lớp học mới'}
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {canManage && showCreateForm && (
        <form
          onSubmit={handleCreateClass}
          className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="cls-name" className="block text-sm font-medium text-slate-700">
                Tên lớp học *
              </label>
              <input
                id="cls-name"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="VD: Lớp Thiếu Nhi T2-T4"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="cls-branch" className="block text-sm font-medium text-slate-700">
                Chi nhánh *
              </label>
              <select
                id="cls-branch"
                required
                value={branchId}
                onChange={(e) => {
                  const nextBranchId = e.target.value;
                  setBranchId(nextBranchId);
                  const branchInsts = instructors.filter(
                    (inst) =>
                      isActiveInstructor(inst) &&
                      inst.branchId === nextBranchId,
                  );
                  const validIds = new Set(branchInsts.map((i) => i.id));
                  const fallbackId = branchInsts[0]?.id ?? '';
                  setSchedules((prev) =>
                    prev.map((slot) =>
                      validIds.has(slot.instructorId)
                        ? slot
                        : { ...slot, instructorId: fallbackId },
                    ),
                  );
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cls-target" className="block text-sm font-medium text-slate-700">
                Đối tượng (độ tuổi / cấp đai)
              </label>
              <input
                id="cls-target"
                value={targetGroup}
                onChange={(e) => setTargetGroup(e.target.value)}
                placeholder="VD: 6-11 tuổi / Đai Trắng - Vàng"
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="cls-cap" className="block text-sm font-medium text-slate-700">
                  Sức chứa lớp
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#0F2942]">
                  <input
                    type="checkbox"
                    checked={isUnlimitedCap}
                    onChange={(e) => setIsUnlimitedCap(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300"
                  />
                  Không giới hạn
                </label>
              </div>
              {isUnlimitedCap ? (
                <p className="mt-1 flex h-[38px] items-center rounded-md border border-slate-200 bg-slate-100 px-3 text-sm text-slate-600">
                  Không giới hạn số lượng học viên
                </p>
              ) : (
                <input
                  id="cls-cap"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(e.target.value)}
                  placeholder="VD: 20"
                  className="mt-1 block h-[38px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm tabular-nums"
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-sm font-medium text-slate-700">
                  Màu nhận diện lớp trên lịch
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: colorHex }}
                    aria-hidden="true"
                  />
                  {CLASS_COLOR_PRESETS.find(
                    (c) => c.hex.toLowerCase() === colorHex.toLowerCase(),
                  )?.label ?? colorHex.toUpperCase()}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {CLASS_COLOR_PRESETS.map((preset) => {
                  const isSelected =
                    preset.hex.toLowerCase() === colorHex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setColorHex(preset.hex)}
                      aria-label={`Chọn màu ${preset.label}`}
                      aria-pressed={isSelected}
                      title={preset.label}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        isSelected
                          ? 'border-slate-900 bg-white text-slate-900 ring-2 ring-slate-900/15'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.hex }}
                        aria-hidden="true"
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
                <label
                  htmlFor="cls-color"
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                >
                  <span
                    className="h-4 w-4 rounded-full border border-slate-300"
                    style={{ backgroundColor: colorHex }}
                    aria-hidden="true"
                  />
                  <span>Màu khác</span>
                  <input
                    id="cls-color"
                    type="color"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                Lịch học cố định hằng tuần
              </span>
              <button
                type="button"
                onClick={addScheduleSlot}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                + Thêm ca học
              </button>
            </div>

            {schedules.map((slot, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-6">
                <select
                  aria-label={`Thứ ca ${idx + 1}`}
                  value={slot.dayOfWeek}
                  onChange={(e) =>
                    setSchedules((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, dayOfWeek: Number(e.target.value) } : item,
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                    <option key={d} value={d}>
                      {formatDayOfWeekVn(d)}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={slot.startTime}
                  onChange={(e) =>
                    setSchedules((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, startTime: e.target.value } : item,
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                />
                <input
                  type="time"
                  value={slot.endTime}
                  onChange={(e) =>
                    setSchedules((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, endTime: e.target.value } : item,
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                />
                <select
                  aria-label={`HLV ca ${idx + 1}`}
                  value={slot.instructorId}
                  onChange={(e) =>
                    setSchedules((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, instructorId: e.target.value } : item,
                      ),
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                >
                  {createBranchInstructors.length === 0 ? (
                    <option value="">Chưa có HLV hoạt động ở cơ sở này</option>
                  ) : (
                    createBranchInstructors.map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {cleanDisplayName(inst.user.fullName)}
                      </option>
                    ))
                  )}
                </select>
                <input
                  value={slot.roomName}
                  onChange={(e) =>
                    setSchedules((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, roomName: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Phòng / sân"
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeScheduleSlot(idx)}
                  disabled={schedules.length <= 1}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium text-slate-600 hover:border-red-300 hover:text-red-700 disabled:opacity-40"
                >
                  Xóa ca
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[40px] rounded-md bg-[#0F2942] px-5 py-2 text-sm font-medium text-white hover:bg-[#163A5C] disabled:opacity-60"
            >
              {submitting ? 'Đang tạo...' : 'Lưu lớp học'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-600">Đang tải danh sách lớp học...</p>
      ) : classes.length === 0 ? (
        <p className="text-sm text-slate-600">
          Chưa có lớp học nào. Nhấn &ldquo;+ Tạo lớp học mới&rdquo; để bắt đầu.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((cls) => {
            const cap = getCapacitySummary(cls.activeEnrollmentCount, cls.maxCapacity);
            const selected = selectedClassId === cls.id;
            return (
              <article
                key={cls.id}
                className={`rounded-lg border p-4 transition ${
                  selected
                    ? 'border-[#0F2942] bg-[#EEF4F9]/40 ring-1 ring-[#0F2942]'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: cls.colorHex }}
                      />
                      <h3 className="font-semibold text-slate-900">{cls.name}</h3>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {cls.code} · {cls.branch.code}
                      {cls.targetGroup ? ` · ${cls.targetGroup}` : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-md border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                      cap.isFull
                        ? 'border-amber-200 bg-amber-50 text-amber-800'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Sĩ số: {cap.label}
                  </span>
                </div>

                {cls.schedules.length > 0 && (
                  <ul className="mt-3 space-y-1 text-xs text-slate-600">
                    {cls.schedules.map((sc) => (
                      <li key={sc.id}>
                        {formatDayOfWeekVn(sc.dayOfWeek)} ({sc.startTime}–{sc.endTime}) —{' '}
                        {cleanDisplayName(sc.instructorName)}
                        {sc.roomName ? ` · ${sc.roomName}` : ''}
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    {cap.isUnlimited ? (
                      <>
                        Sức chứa: <strong>Không giới hạn</strong>
                      </>
                    ) : (
                      <>
                        Danh sách chờ: <strong className="tabular-nums">{cls.waitingListCount}</strong>
                      </>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedClassId(cls.id)}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {selected ? 'Đang xem chi tiết' : 'Quản lý ghi danh & lịch'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {selectedClassId && roster && (
        <div className="space-y-4 rounded-xl border border-blue-200 bg-slate-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Chi tiết lớp: {roster.class.name} ({roster.class.code})
              </h3>
              <p className="text-xs text-slate-600">
                Sĩ số đang học:{' '}
                <strong className="tabular-nums">
                  {roster.class.maxCapacity <= 0
                    ? `${roster.enrollments.length} học viên (Không giới hạn)`
                    : `${roster.enrollments.length}/${roster.class.maxCapacity}`}
                </strong>
                {roster.class.maxCapacity > 0 && (
                  <> · Danh sách chờ: {roster.waitingList.length}</>
                )}
              </p>
            </div>
            {canManage && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openEditClassModal}
                  className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Sửa lớp &amp; Lịch tuần
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerateSessions()}
                  className="min-h-[38px] rounded-md border border-[#0F2942] bg-white px-3 py-1.5 text-xs font-medium text-[#0F2942] hover:bg-slate-50"
                >
                  Sinh buổi học 14 ngày tới
                </button>
              </div>
            )}
          </div>

          {canManage && (
            <form
              onSubmit={handleSaveCapacity}
              className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs"
            >
              <span className="font-semibold text-slate-700">Chỉnh sức chứa:</span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editCapUnlimited}
                  onChange={(e) => setEditCapUnlimited(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300"
                />
                Không giới hạn
              </label>
              {!editCapUnlimited && (
                <input
                  type="number"
                  aria-label="Số lượng học viên tối đa"
                  min={1}
                  max={500}
                  required
                  value={editCapValue}
                  onChange={(e) => setEditCapValue(e.target.value)}
                  className="h-8 w-24 rounded-md border border-slate-300 bg-white px-2.5 text-sm tabular-nums"
                />
              )}
              <button
                type="submit"
                disabled={savingCap}
                className="h-8 rounded-md bg-[#0F2942] px-3 text-xs font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
              >
                {savingCap ? 'Đang lưu...' : 'Lưu sức chứa'}
              </button>
            </form>
          )}

          {canManage && (
            <form onSubmit={handleEnroll} className="flex flex-wrap gap-2">
              <select
                aria-label="Chọn võ sinh để ghi danh"
                value={enrollStudentId}
                onChange={(e) => setEnrollStudentId(e.target.value)}
                required
                className="min-h-[44px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">-- Chọn võ sinh để ghi danh vào lớp --</option>
                {students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.studentCode} — {st.fullName} (
                    {STUDENT_STATUS_LABELS[st.status] || st.status})
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="min-h-[40px] rounded-md bg-[#0F2942] px-4 py-2 text-sm font-medium text-white hover:bg-[#163A5C]"
              >
                Ghi danh
              </button>
            </form>
          )}

          <div className={roster.class.maxCapacity > 0 || roster.waitingList.length > 0 ? 'grid gap-4 lg:grid-cols-2' : ''}>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h4 className="text-sm font-semibold text-slate-900">
                Võ sinh đang học ({roster.enrollments.length})
              </h4>
              {roster.enrollments.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">Chưa có võ sinh nào trong lớp.</p>
              ) : (
                <ul className="mt-2 divide-y divide-slate-100 text-sm">
                  {roster.enrollments.map((en) => (
                    <li
                      key={en.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div>
                        <span className="font-medium text-slate-900">
                          {en.student.fullName}
                        </span>
                        <span className="ml-2 font-mono text-xs text-slate-500">
                          {en.student.studentCode}
                        </span>
                      </div>
                      {canManage && classes.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Chuyển lớp cho ${en.student.fullName}`}
                            value={transferTargetByStudent[en.student.id] || ''}
                            onChange={(e) =>
                              setTransferTargetByStudent((prev) => ({
                                ...prev,
                                [en.student.id]: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="">Chuyển sang...</option>
                            {classes
                              .filter((c) => c.id !== selectedClassId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            disabled={!transferTargetByStudent[en.student.id]}
                            onClick={() => void handleTransfer(en.student.id)}
                            className="rounded bg-slate-800 px-2 py-1 text-xs font-medium text-white hover:bg-slate-900 disabled:opacity-40"
                          >
                            Chuyển
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {(roster.class.maxCapacity > 0 || roster.waitingList.length > 0) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
                <h4 className="text-sm font-semibold text-amber-900">
                  Danh sách chờ ({roster.waitingList.length})
                </h4>
                {roster.waitingList.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-600">
                    Chưa có học viên nào trong danh sách chờ.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-amber-100 text-sm">
                    {roster.waitingList.map((wl) => (
                      <li key={wl.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                        <div>
                          <span className="font-medium text-slate-900">
                            #{wl.priorityOrder} — {wl.student.fullName}
                          </span>
                          <span className="ml-2 font-mono text-xs text-slate-600">
                            {wl.student.studentCode}
                          </span>
                        </div>
                        {canManage &&
                          (roster.class.maxCapacity <= 0 ||
                            roster.enrollments.length < roster.class.maxCapacity) && (
                            <button
                              type="button"
                              onClick={() => void handlePromoteWaiting(wl.id)}
                              className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                            >
                              Đưa vào lớp
                            </button>
                          )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <h4 className="text-sm font-semibold text-slate-900">
              Các buổi học đã sinh ({sessions.length})
            </h4>
            {sortedSessions.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                Chưa có buổi học nào. Nhấn &ldquo;Sinh buổi học 14 ngày tới&rdquo; để tạo tự động.
              </p>
            ) : (
              <div className="mt-2 grid max-h-[420px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {sortedSessions.map((ses) => {
                  const isCancelled = ses.status === 'cancelled_by_club';
                  const isSessionBusy = busySessionId === ses.id;
                  return (
                    <div
                      key={ses.id}
                      className={`rounded-lg border px-3 py-2.5 text-xs ${
                        isCancelled
                          ? 'border-red-200 bg-red-50/40'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-semibold tabular-nums text-slate-900">
                          {formatDateVn(ses.sessionDate)} · {ses.startTime}–
                          {ses.endTime}
                        </p>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            isCancelled
                              ? 'border-red-200 bg-red-50 text-red-700'
                              : ses.status === 'completed'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {SESSION_STATUS_LABELS[ses.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">
                        {ses.substituteInstructor
                          ? `Dạy thay: ${cleanDisplayName(ses.substituteInstructor.user.fullName)} (Chính: ${cleanDisplayName(ses.instructor.user.fullName)})`
                          : `HLV: ${cleanDisplayName(ses.instructor.user.fullName)}`}
                      </p>
                      {canManage && !isCancelled && (
                        <div className="mt-2 space-y-1.5 border-t border-slate-200/80 pt-2">
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Chọn HLV dạy thay buổi ${formatDateVn(ses.sessionDate)}`}
                              value={subInstructorDraft[ses.id] ?? ''}
                              disabled={isSessionBusy}
                              onChange={(e) =>
                                setSubInstructorDraft((prev) => ({
                                  ...prev,
                                  [ses.id]: e.target.value,
                                }))
                              }
                              className="h-8 min-w-0 flex-1 rounded border border-slate-300 bg-white px-2 text-xs"
                            >
                              <option value="">HLV chính (không dạy thay)</option>
                              {selectedBranchInstructors.map((inst) => (
                                <option key={inst.id} value={inst.id}>
                                  {cleanDisplayName(inst.user.fullName)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={isSessionBusy}
                              onClick={() =>
                                void handleSaveSubstituteInstructor(ses.id)
                              }
                              className="h-8 shrink-0 rounded bg-[#0F2942] px-2 text-[11px] font-medium text-white hover:bg-[#163A5C] disabled:opacity-50"
                            >
                              Lưu
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={isSessionBusy}
                            onClick={() => setCancellingSession(ses)}
                            className="w-full rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Hủy buổi do CLB
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Sửa lớp & Lịch tuần */}
      {showEditClassModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-class-modal-title"
          onClick={() => {
            if (!savingClassEdit) setShowEditClassModal(false);
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3
                id="edit-class-modal-title"
                className="text-sm font-semibold text-slate-900"
              >
                Sửa thông tin lớp &amp; Lịch học tuần
              </h3>
              <button
                type="button"
                disabled={savingClassEdit}
                onClick={() => setShowEditClassModal(false)}
                aria-label="Đóng cửa sổ sửa lớp"
                className="min-h-[36px] min-w-[36px] rounded-md border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSaveClassAndSchedules}
              className="flex-1 space-y-4 overflow-y-auto p-5"
            >
              {editClassError && (
                <div
                  role="alert"
                  className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  {editClassError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-cls-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Tên lớp học *
                  </label>
                  <input
                    id="edit-cls-name"
                    required
                    value={editClsName}
                    onChange={(e) => setEditClsName(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-cls-target"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Nhóm đối tượng
                  </label>
                  <input
                    id="edit-cls-target"
                    value={editClsTarget}
                    onChange={(e) => setEditClsTarget(e.target.value)}
                    placeholder="VD: Thiếu nhi 6–11 tuổi"
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-cls-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Trạng thái lớp
                  </label>
                  <select
                    id="edit-cls-status"
                    value={editClsStatus}
                    onChange={(e) =>
                      setEditClsStatus(e.target.value as ClassStatus)
                    }
                    className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    {Object.entries(CLASS_STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block text-xs font-semibold text-slate-700">
                    Màu nhận diện lớp
                  </span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CLASS_COLOR_PRESETS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => setEditClsColor(preset.hex)}
                        aria-label={preset.label}
                        className={`h-7 w-7 rounded-full border-2 ${
                          editClsColor === preset.hex
                            ? 'border-slate-900 scale-110'
                            : 'border-white'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      />
                    ))}
                  </div>
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={editClsUnlimited}
                      onChange={(e) => setEditClsUnlimited(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Sức chứa không giới hạn
                  </label>
                  {!editClsUnlimited && (
                    <input
                      type="number"
                      min={1}
                      max={500}
                      required
                      aria-label="Sức chứa tối đa của lớp"
                      value={editClsMaxCap}
                      onChange={(e) => setEditClsMaxCap(e.target.value)}
                      className="h-8 w-24 rounded border border-slate-300 bg-white px-2 text-sm tabular-nums"
                    />
                  )}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Lịch học hàng tuần ({editClsSchedules.length} ca)
                  </h4>
                  <button
                    type="button"
                    disabled={!selectedBranchInstructors[0]}
                    onClick={() => {
                      if (!selectedBranchInstructors[0]) return;
                      setEditClsSchedules((prev) => [
                        ...prev,
                        {
                          dayOfWeek: 4,
                          startTime: '17:30',
                          endTime: '19:00',
                          roomName: 'Sân tập 1',
                          instructorId: selectedBranchInstructors[0].id,
                        },
                      ]);
                    }}
                    className="rounded-md border border-[#0F2942] bg-white px-2.5 py-1 text-xs font-medium text-[#0F2942] hover:bg-slate-50 disabled:opacity-50"
                  >
                    + Thêm ca học
                  </button>
                </div>

                {editClsSchedules.map((slot, idx) => (
                  <div
                    key={idx}
                    className="grid gap-2 rounded-md border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-12"
                  >
                    <select
                      aria-label="Thứ trong tuần"
                      value={slot.dayOfWeek}
                      onChange={(e) =>
                        setEditClsSchedules((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, dayOfWeek: Number(e.target.value) }
                              : item,
                          ),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-2"
                    >
                      {[2, 3, 4, 5, 6, 7, 1].map((day) => (
                        <option key={day} value={day}>
                          {formatDayOfWeekVn(day)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="time"
                      aria-label="Giờ bắt đầu"
                      value={slot.startTime}
                      onChange={(e) =>
                        setEditClsSchedules((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, startTime: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs tabular-nums sm:col-span-2"
                    />
                    <input
                      type="time"
                      aria-label="Giờ kết thúc"
                      value={slot.endTime}
                      onChange={(e) =>
                        setEditClsSchedules((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, endTime: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs tabular-nums sm:col-span-2"
                    />
                    <select
                      aria-label="HLV phụ trách ca"
                      value={slot.instructorId}
                      onChange={(e) =>
                        setEditClsSchedules((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, instructorId: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-3"
                    >
                      {selectedBranchInstructors.length === 0 ? (
                        <option value="">Chưa có HLV hoạt động</option>
                      ) : (
                        selectedBranchInstructors.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {cleanDisplayName(inst.user.fullName)}
                          </option>
                        ))
                      )}
                    </select>
                    <input
                      type="text"
                      aria-label="Phòng / Sân tập"
                      placeholder="Sân tập..."
                      value={slot.roomName}
                      onChange={(e) =>
                        setEditClsSchedules((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, roomName: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs sm:col-span-2"
                    />
                    <button
                      type="button"
                      disabled={editClsSchedules.length <= 1}
                      onClick={() =>
                        setEditClsSchedules((prev) =>
                          prev.filter((_, i) => i !== idx),
                        )
                      }
                      className="h-9 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 sm:col-span-1"
                    >
                      Xóa
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  disabled={savingClassEdit}
                  onClick={() => setShowEditClassModal(false)}
                  className="min-h-[38px] rounded-md border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingClassEdit}
                  className="min-h-[38px] rounded-md bg-[#0F2942] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5C] disabled:opacity-60"
                >
                  {savingClassEdit ? 'Đang lưu...' : 'Lưu lớp & lịch tuần'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(cancellingSession)}
        title="Hủy buổi học do CLB"
        description={
          cancellingSession
            ? `Xác nhận hủy buổi học ngày ${formatDateVn(cancellingSession.sessionDate)} (${cancellingSession.startTime}–${cancellingSession.endTime})? Buổi học đã hủy sẽ khóa điểm danh và không tính vào chuỗi vắng của học viên.`
            : ''
        }
        confirmLabel="Xác nhận hủy buổi"
        variant="danger"
        busy={Boolean(busySessionId)}
        onConfirm={() => void confirmCancelSession()}
        onCancel={() => setCancellingSession(null)}
      />
        </>
      )}
    </div>
  );
}
