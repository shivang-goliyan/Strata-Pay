import { AsyncLocalStorage } from 'async_hooks';

export interface TenantContext {
  tenantId: string;
  isolationMode: 'SHARED' | 'DEDICATED';
  schemaName: string | null;
}

export const tenantStore = new AsyncLocalStorage<{
  ctx: TenantContext;
  prisma: any;
}>();
