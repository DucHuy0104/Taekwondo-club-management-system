import { apiFetch } from '@/shared/api/client';

export type ClassStatus = 'open' | 'active' | 'paused' | 'closed';

export interface InstructorItem {
  id: string;
  branchId: string;
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
  };
  beltRank?: {
    name: string;
    colorHex: string;
  } | null;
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
  instructor: { user: { fullName: string } };
  substituteInstructor?: { user: { fullName: string } } | null;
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

export async function fetchInstructors() {
  return apiFetch<{ items: InstructorItem[] }>('/classes/instructors');
}

export async function fetchClasses(search?: string) {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiFetch<{ items: TrainingClassItem[] }>(`/classes${qs}`);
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
