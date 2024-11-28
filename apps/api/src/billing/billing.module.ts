import { Module } from '@nestjs/common';
import Redis from 'ioredis';
import { AppConfigService } from '../config/config.service';
import { StripeService } from './stripe.service';
import { PlanChangeService } from './plan-change.service';
import { PlanController, SubscriptionController, InvoiceController } from './billing.controller';
import { StripeWebhookController } from './stripe-webhook.controller';

@Module({
  controllers: [
    PlanController,
    SubscriptionController,
    InvoiceController,
    StripeWebhookController,
  ],
  providers: [
    AppConfigService,
    StripeService,
    PlanChangeService,
    {
      provide: 'BILLING_REDIS',
      useFactory: (config: AppConfigService) => new Redis(config.redisUrl),
      inject: [AppConfigService],
    },
  ],
  exports: [StripeService],
})
export class BillingModule {}
