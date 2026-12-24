import { apiFetch } from '@/shared/api/client';

export type RecordStatus = 'active' | 'inactive';

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address: string | null;
  status: RecordStatus;
  createdAt: string;
}

export interface SystemSettingRecord {
  key: string;
  value: string;
  valueType: string;
  description: string | null;
  updatedAt: string | null;
}

export interface SettingsOverviewResponse {
  branches: BranchRecord[];
  settings: SystemSettingRecord[];
}

export interface CreateBranchPayload {
  code: string;
  name: string;
  address?: string;
  status?: RecordStatus;
}

export interface UpdateBranchPayload {
  name?: string;
  address?: string;
  status?: RecordStatus;
}

export async function fetchSettingsOverview() {
  return apiFetch<SettingsOverviewResponse>('/settings');
}

export async function updateSystemSettings(
  settings: Array<{ key: string; value: string }>,
) {
  return apiFetch<{ settings: SystemSettingRecord[]; message: string }>(
    '/settings',
    {
      method: 'PATCH',
      body: JSON.stringify({ settings }),
    },
  );
}

export async function createBranch(payload: CreateBranchPayload) {
  return apiFetch<{ branch: BranchRecord; message: string }>(
    '/settings/branches',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateBranch(id: string, payload: UpdateBranchPayload) {
  return apiFetch<{ branch: BranchRecord; message: string }>(
    `/settings/branches/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}
