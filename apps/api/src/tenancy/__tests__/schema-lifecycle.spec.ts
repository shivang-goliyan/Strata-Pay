import { Test, TestingModule } from '@nestjs/testing';
import { SchemaLifecycleService } from '../schema-lifecycle.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('SchemaLifecycleService', () => {
  let service: SchemaLifecycleService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: jest.fn(),
      $transaction: jest.fn(),
      tenant: { findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchemaLifecycleService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(SchemaLifecycleService);
  });

  it('dedicated schema created correctly', async () => {
    await service.createSchema('tenant_acme');

    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'CREATE SCHEMA IF NOT EXISTS "tenant_acme"',
    );

    // should create tables using LIKE INCLUDING ALL
    const calls = prisma.$executeRawUnsafe.mock.calls;
    const tableCalls = calls.filter((c: string[]) =>
      c[0].includes('LIKE public.'),
    );
    expect(tableCalls.length).toBeGreaterThan(0);
    expect(tableCalls[0][0]).toContain('INCLUDING ALL');
  });

  it('rejects invalid schema names', async () => {
    await expect(service.createSchema('tenant_acme; DROP TABLE')).rejects.toThrow(
      'Invalid schema name',
    );
    await expect(service.createSchema('UPPER_CASE')).rejects.toThrow(
      'Invalid schema name',
    );
  });

  it('data migrates to dedicated schema', async () => {
    const txMock = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: jest.fn().mockResolvedValue([{ count: BigInt(5) }]),
    };
    prisma.$transaction.mockImplementation(async (fn: any) => fn(txMock));

    await service.migrateDataToSchema('tenant123', 'tenant_acme');

    // should insert into dedicated schema
    const insertCalls = txMock.$executeRawUnsafe.mock.calls.filter(
      (c: any[]) => c[0].includes('INSERT INTO'),
    );
    expect(insertCalls.length).toBeGreaterThan(0);

    // should delete from public after copy
    const deleteCalls = txMock.$executeRawUnsafe.mock.calls.filter(
      (c: any[]) => c[0].includes('DELETE FROM'),
    );
    expect(deleteCalls.length).toBeGreaterThan(0);
  });

  it('verifies row counts during migration', async () => {
    const txMock = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
      $queryRawUnsafe: jest.fn()
        .mockResolvedValueOnce([{ count: BigInt(3) }]) // source
        .mockResolvedValueOnce([{ count: BigInt(2) }]), // dest — mismatch
    };
    prisma.$transaction.mockImplementation(async (fn: any) => fn(txMock));

    await expect(
      service.migrateDataToSchema('tenant123', 'tenant_acme'),
    ).rejects.toThrow('Row count mismatch');
  });

  it('lists dedicated schemas', async () => {
    prisma.tenant.findMany.mockResolvedValue([
      { schemaName: 'tenant_globex' },
      { schemaName: 'tenant_acme' },
    ]);

    const schemas = await service.listDedicatedSchemas();
    expect(schemas).toEqual(['tenant_globex', 'tenant_acme']);
  });

  it('tears down schema', async () => {
    await service.teardownSchema('tenant_acme');
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'DROP SCHEMA IF EXISTS "tenant_acme" CASCADE',
    );
  });

  it('applies DDL to schema', async () => {
    const txMock = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(undefined),
    };
    prisma.$transaction.mockImplementation(async (fn: any) => fn(txMock));

    await service.applyDDL('tenant_globex', 'ALTER TABLE "User" ADD COLUMN foo TEXT');

    expect(txMock.$executeRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('search_path'),
    );
    expect(txMock.$executeRawUnsafe).toHaveBeenCalledWith(
      'ALTER TABLE "User" ADD COLUMN foo TEXT',
    );
  });
});
