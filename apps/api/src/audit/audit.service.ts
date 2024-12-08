import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { ActorType, AuditAction } from '@prisma/client';

export interface WriteAuditParams {
  tenantId: string;
  actorId: string | null;
  actorType: ActorType;
  action: AuditAction;
  entityType: string;
  entityId: string;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  private logger = new Logger(AuditService.name);

  constructor(private prisma: PrismaService) {}

  async write(params: WriteAuditParams) {
    try {
      await this.prisma.auditLog.create({
        data: {
          tenantId: params.tenantId,
          actorId: params.actorId,
          actorType: params.actorType,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId,
          oldValues: (params.oldValues ?? null) as any,
          newValues: (params.newValues ?? null) as any,
          metadata: (params.metadata ?? {}) as any,
          timestamp: new Date(),
        },
      });
    } catch (err) {
      this.logger.warn(`Failed to write audit log: ${(err as Error).message}`);
    }
  }
}
