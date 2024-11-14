import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { BullModule } from '@nestjs/bullmq';
import { AppConfigService } from '../config/config.service';
import { TenantCacheService } from './tenant-cache.service';
import { TenantContextInterceptor } from './tenant-context.interceptor';
import { TenantService } from './tenant.service';
import { TenantController } from './tenant.controller';
import { SchemaLifecycleService } from './schema-lifecycle.service';
import { MigrationOrchestratorService } from './migration-orchestrator.service';
import { MigrationProcessor } from './migration.processor';

@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: (config: AppConfigService) => ({
        connection: {
          host: config.redisHost,
          port: config.redisPort,
        },
      }),
      inject: [AppConfigService],
    }),
    BullModule.registerQueue({
      name: 'schema-migration',
    }),
  ],
  controllers: [TenantController],
  providers: [
    AppConfigService,
    TenantCacheService,
    TenantService,
    SchemaLifecycleService,
    MigrationOrchestratorService,
    MigrationProcessor,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantContextInterceptor,
    },
  ],
  exports: [TenantCacheService, SchemaLifecycleService, MigrationOrchestratorService],
})
export class TenancyModule {}
