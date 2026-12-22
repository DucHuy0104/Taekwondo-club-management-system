export enum RoleCode {
  ADMIN = 'ADMIN',
  INSTRUCTOR = 'INSTRUCTOR',
  RECEPTIONIST = 'RECEPTIONIST',
  ACCOUNTANT = 'ACCOUNTANT',
  PARENT = 'PARENT',
  STUDENT = 'STUDENT',
  EXAMINER = 'EXAMINER',
}

export interface AuthenticatedUser {
  userId: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roles: RoleCode[];
  branchIds: string[];
}
