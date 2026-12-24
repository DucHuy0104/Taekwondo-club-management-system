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
  userId?: string | null;
  familyAccountId?: string | null;
  branch?: BranchOption | null;
  currentBelt?: {
    id: string;
    code: string;
    name: string;
    colorHex: string;
  } | null;
  user?: {
    id: string;
    fullName?: string;
    email: string | null;
    phone: string | null;
    status: string;
  } | null;
  familyAccount?: {
    id: string;
    guardianName: string;
    phone: string;
    email?: string | null;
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

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface StudentSummaryResponse {
  total: number;
  active: number;
  pendingOrTrial: number;
  onHold: number;
  locked: number;
  archived: number;
  beltDistribution: Array<{
    name: string;
    colorHex: string;
    count: number;
    percent: number;
  }>;
}

export async function fetchStudentCatalog() {
  return apiFetch<StudentCatalog>('/students/meta/catalog');
}

export async function fetchStudentSummary(branchId?: string) {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  return apiFetch<StudentSummaryResponse>(`/students/summary${qs}`);
}

export async function fetchStudents(params?: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
}) {
  const qs = new URLSearchParams({
    page: String(params?.page ?? 1),
    pageSize: String(params?.pageSize ?? 20),
  });
  if (params?.search) qs.set('search', params.search);
  if (params?.status) qs.set('status', params.status);
  return apiFetch<{ items: StudentItem[]; pagination: PaginationMeta }>(
    `/students?${qs.toString()}`,
  );
}

// GAP-03: Iterate through all pages (100/page) for selectors so clubs with >50 students are never truncated
export async function fetchAllStudents(params?: {
  search?: string;
  status?: string;
}): Promise<{ items: StudentItem[]; total: number }> {
  const firstPage = await fetchStudents({
    page: 1,
    pageSize: 100,
    search: params?.search,
    status: params?.status,
  });

  const allItems = [...firstPage.items];
  const totalPages = Math.min(firstPage.pagination?.totalPages ?? 1, 50);

  for (let page = 2; page <= totalPages; page += 1) {
    const nextPage = await fetchStudents({
      page,
      pageSize: 100,
      search: params?.search,
      status: params?.status,
    });
    allItems.push(...nextPage.items);
  }

  return {
    items: allItems,
    total: firstPage.pagination?.total ?? allItems.length,
  };
}

export async function fetchStudentDetail(id: string) {
  return apiFetch<StudentItem>(`/students/${encodeURIComponent(id)}`);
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
    fullName?: string;
    gender?: Gender;
    phone?: string | null;
    healthNote?: string | null;
    currentBeltId?: string;
    familyAccountId?: string | null;
    status?: StudentStatus;
    guardianConsentConfirmed?: boolean;
  },
) {
  return apiFetch<StudentItem>(`/students/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function createStudentAccount(
  studentId: string,
  payload: {
    email?: string;
    phone?: string;
    password: string;
  },
) {
  return apiFetch<{
    studentId: string;
    user: {
      id: string;
      fullName: string;
      email: string | null;
      phone: string | null;
      status: string;
    };
    message: string;
  }>(`/students/${encodeURIComponent(studentId)}/account`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function archiveStudent(id: string) {
  return apiFetch<{ id: string; status: StudentStatus; message: string }>(
    `/students/${id}/archive`,
    { method: 'POST' },
  );
}
