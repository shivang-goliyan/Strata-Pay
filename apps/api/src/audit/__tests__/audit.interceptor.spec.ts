import { ExecutionContext, CallHandler } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { AuditInterceptor } from '../audit.interceptor';

function mockPrisma() {
  return {
    $tenant: {
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    },
  };
}

function buildContext(overrides: {
  method?: string;
  user?: any;
  body?: any;
  url?: string;
  params?: any;
  route?: any;
} = {}) {
  const req = {
    method: overrides.method ?? 'POST',
    user: overrides.user ?? { tenantId: 't1', sub: 'u1', isApiKey: false },
    body: overrides.body ?? { name: 'test' },
    url: overrides.url ?? '/api/v1/webhooks',
    ip: '127.0.0.1',
    headers: { 'user-agent': 'jest' },
    params: overrides.params ?? {},
    route: overrides.route ?? { path: '/api/v1/webhooks' },
  };

  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('AuditInterceptor', () => {
  let interceptor: AuditInterceptor;
  let prisma: ReturnType<typeof mockPrisma>;
  let reflector: Reflector;

  beforeEach(() => {
    prisma = mockPrisma();
    reflector = new Reflector();
    interceptor = new AuditInterceptor(prisma as any, reflector);
  });

  it('audit captures create mutation', (done) => {
    const ctx = buildContext({ method: 'POST', body: { name: 'Acme' } });
    const handler: CallHandler = { handle: () => of({ id: 'new-1' }) };

    interceptor.intercept(ctx, handler).subscribe({
      next: () => {
        setTimeout(() => {
          expect(prisma.$tenant.auditLog.create).toHaveBeenCalledWith(
            expect.objectContaining({
              data: expect.objectContaining({
                action: 'CREATE',
                entityType: 'webhooks',
                newValues: { name: 'Acme' },
              }),
            }),
          );
          done();
        }, 10);
      },
    });
  });

  it('audit captures update with old/new', (done) => {
    const ctx = buildContext({
      method: 'PUT',
      body: { name: 'Updated' },
      params: { id: 'item-1' },
    });
    const req = ctx.switchToHttp().getRequest() as any;
    req.__auditMeta = {
      action: 'UPDATE',
      entityType: 'plans',
      entityId: 'item-1',
      oldValues: { name: 'Original' },
    };

    const handler: CallHandler = { handle: () => of({ id: 'item-1' }) };

    interceptor.intercept(ctx, handler).subscribe({
      next: () => {
        setTimeout(() => {
          const call = prisma.$tenant.auditLog.create.mock.calls[0][0];
          expect(call.data.action).toBe('UPDATE');
          expect(call.data.oldValues).toEqual({ name: 'Original' });
          expect(call.data.newValues).toEqual({ name: 'Updated' });
          done();
        }, 10);
      },
    });
  });

  it('audit captures delete', (done) => {
    const ctx = buildContext({ method: 'DELETE', params: { id: 'del-1' } });
    const handler: CallHandler = { handle: () => of({ deleted: true }) };

    interceptor.intercept(ctx, handler).subscribe({
      next: () => {
        setTimeout(() => {
          const call = prisma.$tenant.auditLog.create.mock.calls[0][0];
          expect(call.data.action).toBe('DELETE');
          expect(call.data.newValues).toBeNull();
          done();
        }, 10);
      },
    });
  });

  it('skips GET requests', (done) => {
    const ctx = buildContext({ method: 'GET' });
    const handler: CallHandler = { handle: () => of([]) };

    interceptor.intercept(ctx, handler).subscribe({
      complete: () => {
        expect(prisma.$tenant.auditLog.create).not.toHaveBeenCalled();
        done();
      },
    });
  });

  it('skips when no tenant', (done) => {
    const ctx = buildContext({ user: { sub: 'u1' } });
    const handler: CallHandler = { handle: () => of({}) };

    interceptor.intercept(ctx, handler).subscribe({
      complete: () => {
        expect(prisma.$tenant.auditLog.create).not.toHaveBeenCalled();
        done();
      },
    });
  });

  it('strips sensitive fields', (done) => {
    const ctx = buildContext({
      method: 'POST',
      body: { email: 'a@b.com', password: 'hunter2', secret: 'shh' },
    });
    const handler: CallHandler = { handle: () => of({ id: 'x' }) };

    interceptor.intercept(ctx, handler).subscribe({
      next: () => {
        setTimeout(() => {
          const call = prisma.$tenant.auditLog.create.mock.calls[0][0];
          expect(call.data.newValues).toEqual({ email: 'a@b.com' });
          done();
        }, 10);
      },
    });
  });
});
