import { apiFetch } from '@/shared/api/client';

export type ClassStatus = 'open' | 'active' | 'paused' | 'closed';

export interface InstructorItem {
  id: string;
  branchId: string;
  status?: 'active' | 'inactive';
  certificates?: string[] | null;
  branch?: { id: string; code: string; name: string };
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    status?: string;
  };
  beltRank?: {
    id?: string;
    code?: string;
    name: string;
    colorHex: string;
  } | null;
}

export interface CreateInstructorPayload {
  branchId: string;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
  beltRankId?: string;
  certificates?: string[];
}

export interface UpdateInstructorPayload {
  fullName?: string;
  phone?: string | null;
  beltRankId?: string | null;
  certificates?: string[];
  branchId?: string;
  status?: 'active' | 'inactive';
}

export interface ClassScheduleItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomName: string | null;
  instructorId: string;
  instructorName: string;
}

export interface TrainingClassItem {
  id: string;
  code: string;
  name: string;
  targetGroup: string | null;
  maxCapacity: number;
  colorHex: string;
  status: ClassStatus;
  branch: { id: string; code: string; name: string };
  activeEnrollmentCount: number;
  waitingListCount: number;
  enrolledStudentIds?: string[];
  schedules: ClassScheduleItem[];
}

export interface RosterResponse {
  class: {
    id: string;
    code: string;
    name: string;
    maxCapacity: number;
  };
  enrollments: Array<{
    id: string;
    enrolledAt: string;
    student: {
      id: string;
      studentCode: string;
      fullName: string;
      status: string;
      currentBelt?: { name: string; colorHex: string } | null;
    };
  }>;
  waitingList: Array<{
    id: string;
    priorityOrder: number;
    student: {
      id: string;
      studentCode: string;
      fullName: string;
      status: string;
    };
  }>;
}

export interface ClassSessionItem {
  id: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  status: 'scheduled' | 'completed' | 'cancelled_by_club';
  instructorId?: string;
  substituteInstructorId?: string | null;
  instructor: { id?: string; user: { fullName: string } };
  substituteInstructor?: { id?: string; user: { fullName: string } } | null;
}

export interface CreateClassPayload {
  branchId: string;
  name: string;
  targetGroup?: string;
  maxCapacity?: number;
  colorHex?: string;
  schedules?: Array<{
    instructorId: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    roomName?: string;
  }>;
}

export async function fetchInstructors(branchId?: string) {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiFetch<{ items: InstructorItem[] }>(`/classes/instructors${qs}`);
}

export async function createInstructor(payload: CreateInstructorPayload) {
  return apiFetch<InstructorItem>('/classes/instructors', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInstructor(
  id: string,
  payload: UpdateInstructorPayload,
) {
  return apiFetch<{ instructor: InstructorItem; message: string }>(
    `/classes/instructors/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function fetchClasses(
  searchOrParams?:
    | string
    | { search?: string; studentId?: string; branchId?: string },
) {
  const qs = new URLSearchParams();
  if (typeof searchOrParams === 'string') {
    if (searchOrParams) qs.set('search', searchOrParams);
  } else if (searchOrParams) {
    if (searchOrParams.search) qs.set('search', searchOrParams.search);
    if (searchOrParams.studentId) qs.set('studentId', searchOrParams.studentId);
    if (searchOrParams.branchId) qs.set('branchId', searchOrParams.branchId);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ items: TrainingClassItem[] }>(`/classes${suffix}`);
}

export async function createClass(payload: CreateClassPayload) {
  return apiFetch<TrainingClassItem>('/classes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateClass(
  classId: string,
  payload: {
    name?: string;
    targetGroup?: string;
    maxCapacity?: number;
    colorHex?: string;
    status?: ClassStatus;
  },
) {
  return apiFetch<TrainingClassItem>(`/classes/${classId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchClassRoster(classId: string) {
  return apiFetch<RosterResponse>(`/classes/${classId}/roster`);
}

export async function enrollStudentInClass(classId: string, studentId: string) {
  return apiFetch<{ outcome: 'enrolled' | 'waitlisted'; message: string }>(
    `/classes/${classId}/enroll`,
    {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    },
  );
}

export async function transferStudentClass(payload: {
  studentId: string;
  fromClassId: string;
  toClassId: string;
  reason?: string;
}) {
  return apiFetch<{ message: string }>('/classes/transfer', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function promoteWaitingListEntry(
  classId: string,
  entryId: string,
) {
  return apiFetch<{ message: string }>(
    `/classes/${classId}/waiting-list/${entryId}/promote`,
    { method: 'POST' },
  );
}

export async function fetchClassSessions(classId: string) {
  return apiFetch<{ items: ClassSessionItem[] }>(`/classes/${classId}/sessions`);
}

export async function updateClassSchedules(
  classId: string,
  schedules: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    instructorId: string;
    roomName?: string;
  }>,
) {
  return apiFetch<{ class: TrainingClassItem; message: string }>(
    `/classes/${encodeURIComponent(classId)}/schedules`,
    {
      method: 'PUT',
      body: JSON.stringify({ schedules }),
    },
  );
}

export async function updateClassSession(
  sessionId: string,
  payload: {
    substituteInstructorId?: string | null;
    status?: 'scheduled' | 'completed' | 'cancelled_by_club';
  },
) {
  return apiFetch<ClassSessionItem>(
    `/classes/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function generateClassSessions(
  classId: string,
  fromDate: string,
  toDate: string,
) {
  return apiFetch<{ createdCount: number; message: string }>(
    `/classes/${classId}/sessions/generate`,
    {
      method: 'POST',
      body: JSON.stringify({ fromDate, toDate }),
    },
  );
}
