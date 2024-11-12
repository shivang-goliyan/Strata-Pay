import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { SchemaLifecycleService } from './schema-lifecycle.service';
import { TenantCacheService } from './tenant-cache.service';

interface IsolationUpgradeData {
  tenantId: string;
  schemaName: string;
}

interface CreateSchemaData {
  tenantId: string;
  schemaName: string;
}

interface DDLPropagationData {
  schemaName: string;
  sql: string;
}

@Processor('schema-migration')
export class MigrationProcessor extends WorkerHost {
  private logger = new Logger(MigrationProcessor.name);

  constructor(
    private prisma: PrismaService,
    private schemaLifecycle: SchemaLifecycleService,
    private cache: TenantCacheService,
  ) {
    super();
  }

  async process(job: Job) {
    this.logger.log(`Processing ${job.name} [${job.id}]`);

    switch (job.name) {
      case 'isolation-upgrade':
        return this.handleIsolationUpgrade(job as Job<IsolationUpgradeData>);
      case 'create-schema':
        return this.handleCreateSchema(job as Job<CreateSchemaData>);
      case 'ddl-propagation':
        return this.handleDDLPropagation(job as Job<DDLPropagationData>);
      default:
        throw new Error(`Unknown job: ${job.name}`);
    }
  }

  private async handleIsolationUpgrade(job: Job<IsolationUpgradeData>) {
    const { tenantId, schemaName } = job.data;

    await job.updateProgress(10);
    await this.schemaLifecycle.createSchema(schemaName);

    await job.updateProgress(40);
    await this.schemaLifecycle.migrateDataToSchema(tenantId, schemaName);

    await job.updateProgress(80);
    await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        isolationMode: 'DEDICATED',
        schemaName,
      },
    });

    await this.cache.invalidate(tenantId);
    await job.updateProgress(100);

    this.logger.log(`Isolation upgrade complete for tenant ${tenantId}`);
    return { tenantId, schemaName };
  }

  private async handleCreateSchema(job: Job<CreateSchemaData>) {
    const { schemaName } = job.data;
    await this.schemaLifecycle.createSchema(schemaName);
    this.logger.log(`Schema created: ${schemaName}`);
    return { schemaName };
  }

  private async handleDDLPropagation(job: Job<DDLPropagationData>) {
    const { schemaName, sql } = job.data;
    await this.schemaLifecycle.applyDDL(schemaName, sql);
    this.logger.log(`DDL applied to ${schemaName}`);
    return { schemaName };
  }
}
