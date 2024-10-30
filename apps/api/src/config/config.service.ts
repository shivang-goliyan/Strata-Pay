import { Injectable } from '@nestjs/common';
import { ConfigService as NestConfigService } from '@nestjs/config';

@Injectable()
export class AppConfigService {
  constructor(private config: NestConfigService) {}

  get databaseUrl(): string {
    return this.config.getOrThrow<string>('DATABASE_URL');
  }

  get redisUrl(): string {
    return this.config.getOrThrow<string>('REDIS_URL');
  }

  get jwtSecret(): string {
    return this.config.getOrThrow<string>('JWT_SECRET');
  }

  get jwtExpiresIn(): string {
    return this.config.get<string>('JWT_EXPIRES_IN', '15m');
  }

  get stripeSecretKey(): string {
    return this.config.getOrThrow<string>('STRIPE_SECRET_KEY');
  }

  get stripeWebhookSecret(): string {
    return this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET');
  }

  get port(): number {
    return this.config.get<number>('PORT', 4000);
  }

  get nodeEnv(): string {
    return this.config.get<string>('NODE_ENV', 'development');
  }

  get isProduction(): boolean {
    return this.nodeEnv === 'production';
  }

  get redisHost(): string {
    const url = new URL(this.redisUrl);
    return url.hostname;
  }

  get redisPort(): number {
    const url = new URL(this.redisUrl);
    return parseInt(url.port || '6379', 10);
  }
}
