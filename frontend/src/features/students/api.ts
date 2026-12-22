import { apiFetch } from '@/shared/api/client';

export type StudentStatus =
  | 'pending'
  | 'trial'
  | 'active'
  | 'on_hold'
  | 'locked'
  | 'archived';

export type Gender = 'male' | 'female' | 'other';

export interface BranchOption {
  id: string;
  code: string;
  name: string;
}

export interface BeltRankOption {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
  colorHex: string;
}

export interface StudentCatalog {
  branches: BranchOption[];
  beltRanks: BeltRankOption[];
  settings: {
    minIndependentStudentAge: number;
  };
}

export interface StudentItem {
  id: string;
  studentCode: string;
  fullName: string;
  dateOfBirth: string;
  age: number;
  gender: Gender;
  phone: string | null;
  healthNote: string | null;
  consentGuardianAt: string | null;
  status: StudentStatus;
  createdAt: string;
  branch?: BranchOption | null;
  currentBelt?: {
    id: string;
    code: string;
    name: string;
    colorHex: string;
  } | null;
}

export interface CreateStudentPayload {
  branchId: string;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  phone?: string;
  healthNote?: string;
  currentBeltId?: string;
  guardianConsentConfirmed?: boolean;
  status?: 'pending' | 'trial' | 'active';
}

export async function fetchStudentCatalog() {
  return apiFetch<StudentCatalog>('/students/meta/catalog');
}

export async function fetchStudents(params?: {
  search?: string;
  status?: string;
}) {
  const qs = new URLSearchParams({ page: '1', pageSize: '50' });
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  return apiFetch<{ items: StudentItem[] }>(`/students?${qs.toString()}`);
}

export async function createStudent(payload: CreateStudentPayload) {
  return apiFetch<StudentItem>('/students', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateStudent(
  id: string,
  payload: {
    status?: StudentStatus;
    guardianConsentConfirmed?: boolean;
  },
) {
  return apiFetch<StudentItem>(`/students/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function archiveStudent(id: string) {
  return apiFetch<{ id: string; status: StudentStatus; message: string }>(
    `/students/${id}/archive`,
    { method: 'POST' },
  );
}
