import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { SchemaLifecycleService } from './schema-lifecycle.service';

@Injectable()
export class MigrationOrchestratorService {
  private logger = new Logger(MigrationOrchestratorService.name);

  constructor(
    @InjectQueue('schema-migration') private queue: Queue,
    private schemaLifecycle: SchemaLifecycleService,
  ) {}

  /**
   * Enqueue DDL propagation jobs for all dedicated schemas.
   * Called after a Prisma migration runs on the public schema.
   */
  async propagateMigration(sql: string): Promise<{ jobIds: string[] }> {
    const schemas = await this.schemaLifecycle.listDedicatedSchemas();

    if (!schemas.length) {
      this.logger.log('No dedicated schemas to propagate to');
      return { jobIds: [] };
    }

    const jobs = await this.queue.addBulk(
      schemas.map((schemaName) => ({
        name: 'ddl-propagation',
        data: { schemaName, sql },
        opts: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
        },
      })),
    );

    const jobIds = jobs.map((j) => j.id!);
    this.logger.log(`Queued DDL propagation for ${schemas.length} schemas`);
    return { jobIds };
  }
}
