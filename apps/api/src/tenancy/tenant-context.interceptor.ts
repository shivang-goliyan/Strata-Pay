import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpStatus,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { PrismaService } from '../prisma/prisma.service';
import { TenantCacheService } from './tenant-cache.service';
import { tenantStore, TenantContext } from './tenant-context.store';
import { AppException } from '../common/exceptions/app.exception';

const SAFE_ID = /^[a-z0-9]+$/;
const SAFE_SCHEMA = /^[a-z0-9_]+$/;

@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  constructor(
    private prisma: PrismaService,
    private cache: TenantCacheService,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;

    if (!user || user.role === 'SUPER_ADMIN') {
      return next.handle();
    }

    const tenantId = user.tenantId;
    if (!tenantId) {
      throw new AppException(
        'No tenant on this account',
        'TENANT_MISSING',
        HttpStatus.FORBIDDEN,
      );
    }

    const tenant = await this.resolveTenant(tenantId);
    this.checkStatus(tenant);

    const tenantCtx: TenantContext = {
      tenantId: tenant.id,
      isolationMode: tenant.isolationMode,
      schemaName: tenant.schemaName,
    };

    return new Observable((subscriber) => {
      this.prisma
        .$transaction(
          async (tx) => {
            await this.setSession(tx, tenantCtx);

            return new Promise((resolve, reject) => {
              tenantStore.run({ ctx: tenantCtx, prisma: tx }, () => {
                next.handle().subscribe({
                  next: (val) => resolve(val),
                  error: (err) => reject(err),
                });
              });
            });
          },
          { maxWait: 10000, timeout: 30000 },
        )
        .then((result) => {
          subscriber.next(result);
          subscriber.complete();
        })
        .catch((err) => subscriber.error(err));
    });
  }

  private async resolveTenant(tenantId: string) {
    let tenant = await this.cache.get(tenantId);
    if (tenant) return tenant;

    tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        slug: true,
        isolationMode: true,
        schemaName: true,
        status: true,
      },
    });

    if (!tenant) {
      throw new AppException(
        'Tenant not found',
        'TENANT_NOT_FOUND',
        HttpStatus.NOT_FOUND,
      );
    }

    await this.cache.set(tenantId, tenant);
    return tenant;
  }

  private checkStatus(tenant: any) {
    if (tenant.status === 'SUSPENDED') {
      throw new AppException(
        'Account suspended',
        'TENANT_SUSPENDED',
        HttpStatus.FORBIDDEN,
      );
    }
    if (tenant.status === 'CHURNED') {
      throw new AppException(
        'Account no longer active',
        'TENANT_CHURNED',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private async setSession(tx: any, ctx: TenantContext) {
    if (ctx.isolationMode === 'SHARED') {
      if (!SAFE_ID.test(ctx.tenantId)) {
        throw new AppException(
          'Bad tenant identifier',
          'INVALID_TENANT',
          HttpStatus.BAD_REQUEST,
        );
      }
      await tx.$executeRawUnsafe(
        `SET LOCAL app.current_tenant_id = '${ctx.tenantId}'`,
      );
    } else {
      if (!ctx.schemaName || !SAFE_SCHEMA.test(ctx.schemaName)) {
        throw new AppException(
          'Bad schema config for tenant',
          'INVALID_SCHEMA',
          HttpStatus.BAD_REQUEST,
        );
      }
      await tx.$executeRawUnsafe(
        `SET LOCAL search_path TO '${ctx.schemaName}', public`,
      );
    }
  }
}
