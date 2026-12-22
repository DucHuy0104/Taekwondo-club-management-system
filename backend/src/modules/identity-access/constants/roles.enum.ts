export enum RoleCode {
  ADMIN = 'ADMIN',
  INSTRUCTOR = 'INSTRUCTOR',
  PARENT = 'PARENT',
  STUDENT = 'STUDENT',
}

export interface AuthenticatedUser {
  userId: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  roles: RoleCode[];
  branchIds: string[];
}
