import { apiFetch } from '@/shared/api/client';
import { UserStatus } from '@/features/auth/api';
import { BranchOption, PaginationMeta, StudentStatus } from './api';

export interface FamilyLinkedStudent {
  id: string;
  studentCode: string;
  fullName: string;
  status: StudentStatus;
  dateOfBirth: string;
}

export interface FamilyAccountItem {
  id: string;
  branchId: string;
  guardianName: string;
  phone: string;
  email: string | null;
  createdAt: string;
  branch: BranchOption;
  user: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    status: UserStatus;
  };
  students: FamilyLinkedStudent[];
}

export interface CreateFamilyPayload {
  branchId: string;
  guardianName: string;
  phone: string;
  email?: string;
  password: string;
  studentIds?: string[];
}

export interface UpdateFamilyPayload {
  guardianName?: string;
  phone?: string;
  email?: string | null;
  status?: UserStatus;
  studentIds?: string[];
}

export async function fetchFamilies(params?: {
  search?: string;
  branchId?: string;
  page?: number;
  pageSize?: number;
}) {
  const qs = new URLSearchParams({
    page: String(params?.page ?? 1),
    pageSize: String(params?.pageSize ?? 20),
  });
  if (params?.search) qs.set('search', params.search);
  if (params?.branchId) qs.set('branchId', params.branchId);
  return apiFetch<{ items: FamilyAccountItem[]; pagination: PaginationMeta }>(
    `/families?${qs.toString()}`,
  );
}

export async function createFamilyAccount(payload: CreateFamilyPayload) {
  return apiFetch<{ family: FamilyAccountItem; message: string }>('/families', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateFamilyAccount(
  id: string,
  payload: UpdateFamilyPayload,
) {
  return apiFetch<{ family: FamilyAccountItem; message: string }>(
    `/families/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}
