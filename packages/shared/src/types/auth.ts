export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MEMBER';

export interface User {
  id: string;
  email: string;
  tenantId: string;
  role: UserRole;
  permissions: string[];
  lastLoginAt: string | null;
  isActive: boolean;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  tenantId: string;
  role: UserRole;
}
