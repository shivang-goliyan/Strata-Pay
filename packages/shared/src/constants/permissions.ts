export const PERMISSIONS = {
  BILLING_READ: 'billing:read',
  BILLING_WRITE: 'billing:write',
  TEAM_READ: 'team:read',
  TEAM_WRITE: 'team:write',
  API_KEY_READ: 'api_key:read',
  API_KEY_WRITE: 'api_key:write',
  WEBHOOK_READ: 'webhook:read',
  WEBHOOK_WRITE: 'webhook:write',
  AUDIT_READ: 'audit:read',
  TENANT_ADMIN: 'tenant:admin',
} as const;

export type Permission = typeof PERMISSIONS[keyof typeof PERMISSIONS];

export const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  SUPER_ADMIN: Object.values(PERMISSIONS),
  TENANT_ADMIN: Object.values(PERMISSIONS),
  MEMBER: [
    PERMISSIONS.BILLING_READ,
    PERMISSIONS.TEAM_READ,
    PERMISSIONS.API_KEY_READ,
    PERMISSIONS.WEBHOOK_READ,
    PERMISSIONS.AUDIT_READ,
  ],
};
