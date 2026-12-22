import { apiFetch } from '@/shared/api/client';

export type RoleCode =
  | 'ADMIN'
  | 'INSTRUCTOR'
  | 'RECEPTIONIST'
  | 'ACCOUNTANT'
  | 'PARENT'
  | 'STUDENT'
  | 'EXAMINER';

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
  status: string;
  createdAt: string;
  roles: Array<{ code: RoleCode; name: string }>;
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

export async function fetchUsers() {
  return apiFetch<{ items: UserListItem[] }>('/users?page=1&pageSize=20');
}

export async function fetchAuditLogs() {
  return apiFetch<{ items: AuditLogItem[] }>('/audit-logs?page=1&pageSize=20');
}
