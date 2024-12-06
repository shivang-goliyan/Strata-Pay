import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { SKIP_AUDIT_KEY } from './skip-audit.decorator';

interface AuditMeta {
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  entityType: string;
  entityId?: string;
  oldValues?: Record<string, unknown>;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private logger = new Logger('AuditInterceptor');

  constructor(
    private prisma: PrismaService,
    private reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_AUDIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return next.handle();

    const req = context.switchToHttp().getRequest();
    const method = req.method;

    const action = this.resolveAction(method);
    if (!action) return next.handle();

    const user = req.user;
    if (!user?.tenantId) return next.handle();

    return next.handle().pipe(
      tap({
        next: (responseBody) => {
          this.writeLog(req, user, action, responseBody).catch((err) =>
            this.logger.warn(`Audit write failed: ${err.message}`),
          );
        },
      }),
    );
  }

  private resolveAction(method: string): 'CREATE' | 'UPDATE' | 'DELETE' | null {
    switch (method) {
      case 'POST': return 'CREATE';
      case 'PUT':
      case 'PATCH': return 'UPDATE';
      case 'DELETE': return 'DELETE';
      default: return null;
    }
  }

  private async writeLog(
    req: any,
    user: any,
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    responseBody: any,
  ) {
    const entityType = this.extractEntityType(req.route?.path || req.url);
    const entityId = req.params?.id || responseBody?.id || 'unknown';
    const actorType = user.isApiKey ? 'API_KEY' : 'USER';

    const newValues = action !== 'DELETE' ? this.sanitize(req.body) : null;

    // Audit metadata from request context (set by services for old values)
    const auditMeta: AuditMeta | undefined = req.__auditMeta;
    const oldValues = auditMeta?.oldValues ?? null;

    await this.prisma.$tenant.auditLog.create({
      data: {
        tenantId: user.tenantId,
        actorId: user.sub || user.id,
        actorType,
        action,
        entityType: auditMeta?.entityType || entityType,
        entityId: auditMeta?.entityId || entityId,
        oldValues: oldValues as any,
        newValues: newValues as any,
        metadata: {
          ip: req.ip,
          userAgent: req.headers?.['user-agent'],
          path: req.url,
        },
        timestamp: new Date(),
      },
    });
  }

  private extractEntityType(path: string): string {
    // /api/v1/webhooks/:id → webhooks
    const segments = path.replace(/^\/api\/v1\//, '').split('/');
    return segments[0] || 'unknown';
  }

  private sanitize(body: any): Record<string, unknown> | null {
    if (!body || typeof body !== 'object') return null;
    const clone = { ...body };
    delete clone.password;
    delete clone.secret;
    delete clone.token;
    return clone;
  }
}
