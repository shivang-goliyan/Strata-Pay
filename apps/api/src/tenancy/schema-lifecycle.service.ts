import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// tables that belong in a dedicated tenant schema
const TENANT_TABLES = [
  'User',
  'Subscription',
  'PlanTransition',
  'Invoice',
  'ApiKey',
  'RefreshToken',
  'MagicLink',
  'WebhookEndpoint',
  'WebhookDelivery',
  'AuditLog',
];

// tables with a direct tenantId FK
const DIRECT_TENANT_TABLES = [
  'User', 'Subscription', 'Invoice', 'ApiKey',
  'WebhookEndpoint', 'AuditLog', 'MagicLink',
];

const SAFE_SCHEMA = /^[a-z0-9_]+$/;

@Injectable()
export class SchemaLifecycleService {
  private logger = new Logger(SchemaLifecycleService.name);

  constructor(private prisma: PrismaService) {}

  async createSchema(schemaName: string): Promise<void> {
    this.validateSchemaName(schemaName);

    await this.prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);

    for (const table of TENANT_TABLES) {
      await this.prisma.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "${schemaName}"."${table}" (LIKE public."${table}" INCLUDING ALL)`,
      );
    }

    this.logger.log(`Created dedicated schema: ${schemaName}`);
  }

  /**
   * Migrate tenant data from shared (public) schema to dedicated schema.
   * Copies rows, verifies counts, deletes originals. All in one transaction.
   */
  async migrateDataToSchema(tenantId: string, schemaName: string): Promise<void> {
    this.validateSchemaName(schemaName);

    await this.prisma.$transaction(async (tx) => {
      // 1. copy tables with direct tenantId
      for (const table of DIRECT_TENANT_TABLES) {
        await tx.$executeRawUnsafe(
          `INSERT INTO "${schemaName}"."${table}" SELECT * FROM public."${table}" WHERE "tenantId" = $1`,
          tenantId,
        );
      }

      // 2. copy child tables (joined through parent)
      await tx.$executeRawUnsafe(
        `INSERT INTO "${schemaName}"."RefreshToken" SELECT rt.* FROM public."RefreshToken" rt
         INNER JOIN public."User" u ON rt."userId" = u.id WHERE u."tenantId" = $1`,
        tenantId,
      );

      await tx.$executeRawUnsafe(
        `INSERT INTO "${schemaName}"."PlanTransition" SELECT pt.* FROM public."PlanTransition" pt
         INNER JOIN public."Subscription" s ON pt."subscriptionId" = s.id WHERE s."tenantId" = $1`,
        tenantId,
      );

      await tx.$executeRawUnsafe(
        `INSERT INTO "${schemaName}"."WebhookDelivery" SELECT wd.* FROM public."WebhookDelivery" wd
         INNER JOIN public."WebhookEndpoint" we ON wd."endpointId" = we.id WHERE we."tenantId" = $1`,
        tenantId,
      );

      // 3. verify row counts match
      await this.verifyMigration(tx, tenantId, schemaName);

      // 4. delete from public in reverse dependency order
      await tx.$executeRawUnsafe(
        `DELETE FROM public."WebhookDelivery" WHERE "endpointId" IN
         (SELECT id FROM public."WebhookEndpoint" WHERE "tenantId" = $1)`,
        tenantId,
      );
      await tx.$executeRawUnsafe(
        `DELETE FROM public."PlanTransition" WHERE "subscriptionId" IN
         (SELECT id FROM public."Subscription" WHERE "tenantId" = $1)`,
        tenantId,
      );
      await tx.$executeRawUnsafe(
        `DELETE FROM public."RefreshToken" WHERE "userId" IN
         (SELECT id FROM public."User" WHERE "tenantId" = $1)`,
        tenantId,
      );

      // direct tenant tables (order matters for FK constraints)
      for (const table of ['AuditLog', 'MagicLink', 'Invoice', 'ApiKey', 'WebhookEndpoint', 'Subscription', 'User']) {
        await tx.$executeRawUnsafe(
          `DELETE FROM public."${table}" WHERE "tenantId" = $1`,
          tenantId,
        );
      }
    }, { timeout: 120000 });

    this.logger.log(`Data migrated to ${schemaName} for tenant ${tenantId}`);
  }

  async teardownSchema(schemaName: string): Promise<void> {
    this.validateSchemaName(schemaName);
    await this.prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    this.logger.log(`Dropped schema: ${schemaName}`);
  }

  async applyDDL(schemaName: string, sql: string): Promise<void> {
    this.validateSchemaName(schemaName);

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SET LOCAL search_path TO '${schemaName}', public`);
      await tx.$executeRawUnsafe(sql);
    });
  }

  async listDedicatedSchemas(): Promise<string[]> {
    const tenants = await this.prisma.tenant.findMany({
      where: { isolationMode: 'DEDICATED', schemaName: { not: null } },
      select: { schemaName: true },
    });
    return tenants.map((t) => t.schemaName!);
  }

  private async verifyMigration(
    tx: any,
    tenantId: string,
    schemaName: string,
  ): Promise<void> {
    for (const table of DIRECT_TENANT_TABLES) {
      const srcResult: any[] = await tx.$queryRawUnsafe(
        `SELECT COUNT(*) as count FROM public."${table}" WHERE "tenantId" = $1`,
        tenantId,
      );
      const srcCount = srcResult[0];
      const dstResult: any[] = await tx.$queryRawUnsafe(
        `SELECT COUNT(*) as count FROM "${schemaName}"."${table}" WHERE "tenantId" = $1`,
        tenantId,
      );
      const dstCount = dstResult[0];

      if (Number(srcCount.count) !== Number(dstCount.count)) {
        throw new Error(
          `Row count mismatch for ${table}: source=${srcCount.count}, dest=${dstCount.count}`,
        );
      }
    }
  }

  private validateSchemaName(name: string): void {
    if (!SAFE_SCHEMA.test(name)) {
      throw new Error(`Invalid schema name: ${name}`);
    }
  }
}
