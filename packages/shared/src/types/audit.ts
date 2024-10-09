export type AuditAction = 'CREATE' | 'UPDATE' | 'DELETE';
export type ActorType = 'USER' | 'API_KEY' | 'SYSTEM' | 'STRIPE_WEBHOOK';

export interface AuditLogEntry {
  id: string;
  tenantId: string;
  actorId: string | null;
  actorType: ActorType;
  action: AuditAction;
  entityType: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  metadata: Record<string, unknown>;
  timestamp: string;
}
