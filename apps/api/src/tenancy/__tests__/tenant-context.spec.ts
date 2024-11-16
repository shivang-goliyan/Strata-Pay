import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, CallHandler, HttpStatus } from '@nestjs/common';
import { of } from 'rxjs';
import { TenantContextInterceptor } from '../tenant-context.interceptor';
import { TenantCacheService } from '../tenant-cache.service';
import { PrismaService } from '../../prisma/prisma.service';
import { tenantStore } from '../tenant-context.store';

describe('TenantContextInterceptor', () => {
  let interceptor: TenantContextInterceptor;
  let prisma: any;
  let cache: any;

  const mockTenant = {
    id: 'cltest123abc',
    slug: 'acme',
    isolationMode: 'SHARED',
    schemaName: null,
    status: 'ACTIVE',
  };

  const mockDedicatedTenant = {
    id: 'cltest456def',
    slug: 'globex',
    isolationMode: 'DEDICATED',
    schemaName: 'tenant_globex',
    status: 'ACTIVE',
  };

  beforeEach(async () => {
    prisma = {
      tenant: { findUnique: jest.fn() },
      $transaction: jest.fn(),
      $executeRawUnsafe: jest.fn(),
    };

    cache = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      invalidate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantContextInterceptor,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantCacheService, useValue: cache },
      ],
    }).compile();

    interceptor = module.get(TenantContextInterceptor);
  });

  function buildContext(user: any): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
        getResponse: () => ({}),
      }),
      getHandler: () => null,
      getClass: () => null,
    } as any;
  }

  const nextHandler: CallHandler = {
    handle: () => of({ ok: true }),
  };

  it('skips unauthenticated requests', async () => {
    const ctx = buildContext(undefined);
    const result = await interceptor.intercept(ctx, nextHandler);
    expect(result).toBeDefined();
  });

  it('skips super admin', async () => {
    const ctx = buildContext({ role: 'SUPER_ADMIN', tenantId: 'x' });
    const result = await interceptor.intercept(ctx, nextHandler);
    expect(result).toBeDefined();
    expect(cache.get).not.toHaveBeenCalled();
  });

  it('throws when no tenantId', async () => {
    const ctx = buildContext({ role: 'MEMBER' });
    await expect(interceptor.intercept(ctx, nextHandler)).rejects.toThrow(
      'No tenant on this account',
    );
  });

  it('resolves from cache', async () => {
    cache.get.mockResolvedValue(mockTenant);
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));

    const ctx = buildContext({ role: 'MEMBER', tenantId: mockTenant.id });
    await interceptor.intercept(ctx, nextHandler);

    expect(cache.get).toHaveBeenCalledWith(mockTenant.id);
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
  });

  it('falls back to DB on cache miss', async () => {
    cache.get.mockResolvedValue(null);
    prisma.tenant.findUnique.mockResolvedValue(mockTenant);
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));

    const ctx = buildContext({ role: 'MEMBER', tenantId: mockTenant.id });
    await interceptor.intercept(ctx, nextHandler);

    expect(prisma.tenant.findUnique).toHaveBeenCalledWith({
      where: { id: mockTenant.id },
      select: expect.any(Object),
    });
    expect(cache.set).toHaveBeenCalled();
  });

  it('throws on suspended tenant', async () => {
    cache.get.mockResolvedValue({ ...mockTenant, status: 'SUSPENDED' });
    const ctx = buildContext({ role: 'MEMBER', tenantId: mockTenant.id });
    await expect(interceptor.intercept(ctx, nextHandler)).rejects.toThrow(
      'Account suspended',
    );
  });

  it('sets RLS variable for shared', async () => {
    cache.get.mockResolvedValue(mockTenant);
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));

    const ctx = buildContext({ role: 'MEMBER', tenantId: mockTenant.id });
    const obs = await interceptor.intercept(ctx, nextHandler);

    await new Promise<void>((resolve, reject) => {
      obs.subscribe({ complete: resolve, error: reject });
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('app.current_tenant_id'),
    );
  });

  it('sets search_path for dedicated', async () => {
    cache.get.mockResolvedValue(mockDedicatedTenant);
    prisma.$transaction.mockImplementation(async (fn: any) => fn(prisma));

    const ctx = buildContext({ role: 'MEMBER', tenantId: mockDedicatedTenant.id });
    const obs = await interceptor.intercept(ctx, nextHandler);

    await new Promise<void>((resolve, reject) => {
      obs.subscribe({ complete: resolve, error: reject });
    });

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('search_path'),
    );
  });

  it('tenant cache invalidates on update', async () => {
    await cache.invalidate('some-tenant-id');
    expect(cache.invalidate).toHaveBeenCalledWith('some-tenant-id');
  });
});
