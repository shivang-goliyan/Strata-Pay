import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { TenantService } from '../tenant.service';
import { TenantCacheService } from '../tenant-cache.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('TenantService', () => {
  let service: TenantService;
  let prisma: any;
  let cache: any;
  let queue: any;

  beforeEach(async () => {
    prisma = {
      tenant: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      user: { create: jest.fn() },
      $transaction: jest.fn(),
    };

    cache = {
      get: jest.fn(),
      set: jest.fn(),
      invalidate: jest.fn(),
    };

    queue = {
      add: jest.fn().mockResolvedValue({ id: 'job-123' }),
      getJob: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantService,
        { provide: PrismaService, useValue: prisma },
        { provide: TenantCacheService, useValue: cache },
        { provide: getQueueToken('schema-migration'), useValue: queue },
      ],
    }).compile();

    service = module.get(TenantService);
  });

  it('lists with pagination', async () => {
    prisma.tenant.findMany.mockResolvedValue([]);
    prisma.tenant.count.mockResolvedValue(0);

    const result = await service.list({ page: 1, limit: 10 });
    expect(result.meta.page).toBe(1);
    expect(result.data).toEqual([]);
  });

  it('lists with filters', async () => {
    prisma.tenant.findMany.mockResolvedValue([]);
    prisma.tenant.count.mockResolvedValue(0);

    await service.list({ status: 'ACTIVE', isolationMode: 'SHARED' });

    expect(prisma.tenant.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: 'ACTIVE',
          isolationMode: 'SHARED',
        }),
      }),
    );
  });

  it('finds tenant by id', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ id: 'abc', name: 'Test' });
    const result = await service.findById('abc');
    expect(result.id).toBe('abc');
  });

  it('throws on missing tenant', async () => {
    prisma.tenant.findUnique.mockResolvedValue(null);
    await expect(service.findById('nope')).rejects.toThrow('Tenant not found');
  });

  it('creates shared tenant', async () => {
    prisma.tenant.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockImplementation(async (fn: any) => {
      const txPrisma = {
        tenant: {
          create: jest.fn().mockResolvedValue({
            id: 'new-id',
            slug: 'newco',
            isolationMode: 'SHARED',
            schemaName: null,
          }),
        },
        user: {
          create: jest.fn().mockResolvedValue({
            id: 'user-1',
            email: 'admin@newco.com',
            role: 'TENANT_ADMIN',
          }),
        },
      };
      return fn(txPrisma);
    });

    const result = await service.create({
      name: 'NewCo',
      slug: 'newco',
      adminEmail: 'admin@newco.com',
      adminPassword: 'password123',
    });

    expect(result.tenant.isolationMode).toBe('SHARED');
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('creates dedicated tenant with queue', async () => {
    prisma.tenant.findUnique.mockResolvedValue(null);
    prisma.$transaction.mockImplementation(async (fn: any) => {
      const txPrisma = {
        tenant: {
          create: jest.fn().mockResolvedValue({
            id: 'ded-id',
            slug: 'bigco',
            isolationMode: 'DEDICATED',
            schemaName: 'tenant_bigco',
          }),
        },
        user: {
          create: jest.fn().mockResolvedValue({
            id: 'user-2',
            email: 'cto@bigco.com',
            role: 'TENANT_ADMIN',
          }),
        },
      };
      return fn(txPrisma);
    });

    const result = await service.create({
      name: 'BigCo',
      slug: 'bigco',
      adminEmail: 'cto@bigco.com',
      adminPassword: 'password123',
      isolationMode: 'DEDICATED',
    });

    expect(result.tenant.isolationMode).toBe('DEDICATED');
    expect(queue.add).toHaveBeenCalledWith('create-schema', expect.any(Object));
  });

  it('rejects duplicate slug', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ id: 'exists' });

    await expect(
      service.create({
        name: 'Dupe',
        slug: 'taken',
        adminEmail: 'a@b.com',
        adminPassword: '12345678',
      }),
    ).rejects.toThrow('Slug already taken');
  });

  it('queues isolation upgrade', async () => {
    prisma.tenant.findUnique.mockResolvedValue({
      id: 't1',
      slug: 'upgrader',
      isolationMode: 'SHARED',
      settings: {},
    });
    prisma.tenant.update.mockResolvedValue({});

    const result = await service.triggerIsolationUpgrade('t1');
    expect(result.jobId).toBe('job-123');
    expect(queue.add).toHaveBeenCalledWith(
      'isolation-upgrade',
      expect.objectContaining({ tenantId: 't1' }),
    );
  });

  it('rejects upgrade for dedicated tenant', async () => {
    prisma.tenant.findUnique.mockResolvedValue({
      id: 't2',
      isolationMode: 'DEDICATED',
    });

    await expect(service.triggerIsolationUpgrade('t2')).rejects.toThrow(
      'Already on dedicated isolation',
    );
  });

  it('returns isolation status', async () => {
    prisma.tenant.findUnique.mockResolvedValue({
      isolationMode: 'SHARED',
      schemaName: null,
      settings: { migrationJobId: 'job-456' },
    });
    queue.getJob.mockResolvedValue({
      getState: jest.fn().mockResolvedValue('active'),
      progress: 40,
      failedReason: null,
    });

    const result = await service.getIsolationStatus('t1');
    expect(result.status).toBe('active');
    expect(result.progress).toBe(40);
  });
});
