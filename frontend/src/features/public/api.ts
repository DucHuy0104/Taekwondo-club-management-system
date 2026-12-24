import { apiFetch } from '@/shared/api/client';
import { BillingCycle } from '@/features/billing/billing-utils';
import { Gender, StudentStatus } from '@/features/students/api';

export type PublicRegistrationType = 'trial' | 'enroll';

export interface PublicBranchItem {
  id: string;
  code: string;
  name: string;
  address: string | null;
}

export interface PublicClassScheduleItem {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomName: string | null;
}

export interface PublicClassItem {
  id: string;
  code: string;
  name: string;
  targetGroup: string | null;
  colorHex: string;
  branchId: string;
  schedules: PublicClassScheduleItem[];
}

export interface PublicTuitionPlanItem {
  id: string;
  code: string;
  name: string;
  billingCycle: BillingCycle;
  priceVnd: string | number;
  branchId: string;
}

export interface PublicCatalogResponse {
  minIndependentStudentAge: number;
  branches: PublicBranchItem[];
  classes: PublicClassItem[];
  tuitionPlans: PublicTuitionPlanItem[];
}

export interface PublicRegistrationPayload {
  branchId: string;
  registrationType: PublicRegistrationType;
  fullName: string;
  dateOfBirth: string;
  gender: Gender;
  phone: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianConsentConfirmed?: boolean;
  desiredClassId?: string;
  healthNote?: string;
}

export interface PublicRegistrationResponse {
  studentCode: string;
  fullName: string;
  status: StudentStatus;
  message: string;
}

export async function fetchPublicCatalog() {
  return apiFetch<PublicCatalogResponse>('/public/catalog', undefined, false);
}

export async function submitPublicRegistration(
  payload: PublicRegistrationPayload,
) {
  return apiFetch<PublicRegistrationResponse>(
    '/public/registrations',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    false,
  );
}
