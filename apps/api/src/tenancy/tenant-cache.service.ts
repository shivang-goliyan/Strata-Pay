import { Injectable, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';

const CACHE_TTL = 300;

@Injectable()
export class TenantCacheService implements OnModuleDestroy {
  private redis: Redis;
  private logger = new Logger(TenantCacheService.name);

  constructor(config: AppConfigService) {
    this.redis = new Redis(config.redisUrl);
  }

  async get(tenantId: string): Promise<Record<string, any> | null> {
    try {
      const raw = await this.redis.get(`tenant:${tenantId}`);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      this.logger.warn(`Cache miss (error): ${(err as Error).message}`);
      return null;
    }
  }

  async set(tenantId: string, data: Record<string, any>): Promise<void> {
    try {
      await this.redis.setex(`tenant:${tenantId}`, CACHE_TTL, JSON.stringify(data));
    } catch {
      // non-critical, log and move on
    }
  }

  async invalidate(tenantId: string): Promise<void> {
    await this.redis.del(`tenant:${tenantId}`);
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
