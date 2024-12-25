import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { WebhookController } from './webhook.controller';
import { WebhookDeliveryService } from './webhook-delivery.service';
import { WebhookDeliveryProcessor } from './webhook-delivery.processor';
import { WebhookEventsListener } from './webhook-events.listener';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'webhook-delivery',
    }),
  ],
  controllers: [WebhookController],
  providers: [
    WebhookDeliveryService,
    WebhookDeliveryProcessor,
    WebhookEventsListener,
  ],
  exports: [WebhookDeliveryService],
})
export class WebhookModule {}
