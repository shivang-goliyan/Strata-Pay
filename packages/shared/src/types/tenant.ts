export type IsolationMode = 'SHARED' | 'DEDICATED';
export type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'CHURNED';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  isolationMode: IsolationMode;
  schemaName: string | null;
  stripeCustomerId: string | null;
  status: TenantStatus;
  settings: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}
