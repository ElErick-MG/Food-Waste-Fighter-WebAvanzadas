import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export type UserRole = 'ADMIN' | 'EMPLOYEE';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export interface GatewayUser {
  id: string;
  sub: string;
  companyId: string;
  companyName: string;
  name: string;
  email: string;
  role: UserRole;
  tokenVersion: number;
}
