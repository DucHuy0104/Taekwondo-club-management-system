import { apiFetch } from '@/shared/api/client';

export type RoleCode = 'ADMIN' | 'INSTRUCTOR' | 'PARENT' | 'STUDENT';

export type UserStatus = 'active' | 'locked' | 'inactive';

export interface AuthUser {
  userId?: string;
  id?: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roles: RoleCode[];
  branchIds: string[];
}

export interface UserListItem {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: UserStatus;
  createdAt: string;
  roles: Array<{
    code: RoleCode;
    name: string;
    branch?: { id: string; code: string; name: string } | null;
    branchId?: string | null;
  }>;
}

export interface CreateUserPayload {
  fullName: string;
  email?: string;
  phone?: string;
  password: string;
  roles: RoleCode[];
  branchId?: string;
}

export interface UpdateUserPayload {
  fullName?: string;
  status?: UserStatus;
  roles?: RoleCode[];
  branchId?: string | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorRole: string | null;
  ipAddress: string | null;
  createdAt: string;
  actor?: {
    id: string;
    fullName: string;
    email: string | null;
  } | null;
}

export async function login(identifier: string, password: string) {
  return apiFetch<{ user: AuthUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export async function getMe() {
  return apiFetch<{ user: AuthUser }>('/auth/me');
}

export async function logout() {
  return apiFetch<{ message: string }>('/auth/logout', { method: 'POST' });
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export async function fetchUsers(page = 1, pageSize = 20) {
  const qs = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  return apiFetch<{ items: UserListItem[]; pagination: PaginationMeta }>(
    `/users?${qs.toString()}`,
  );
}

export async function createUser(payload: CreateUserPayload) {
  return apiFetch<UserListItem>('/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateUser(id: string, payload: UpdateUserPayload) {
  return apiFetch<UserListItem>(`/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function fetchAuditLogs(params?: {
  page?: number;
  pageSize?: number;
  entityType?: string;
  action?: string;
}) {
  const qs = new URLSearchParams({
    page: String(params?.page ?? 1),
    pageSize: String(params?.pageSize ?? 20),
  });
  if (params?.entityType) qs.set('entityType', params.entityType);
  if (params?.action) qs.set('action', params.action);
  return apiFetch<{ items: AuditLogItem[]; pagination: PaginationMeta }>(
    `/audit-logs?${qs.toString()}`,
  );
}
