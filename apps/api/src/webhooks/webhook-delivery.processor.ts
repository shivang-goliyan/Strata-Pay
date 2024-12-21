import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WebhookDeliveryService } from './webhook-delivery.service';

@Processor('webhook-delivery')
export class WebhookDeliveryProcessor extends WorkerHost {
  private logger = new Logger(WebhookDeliveryProcessor.name);

  constructor(private deliveryService: WebhookDeliveryService) {
    super();
  }

  async process(job: Job<{ deliveryId: string }>) {
    this.logger.debug(`Processing delivery ${job.data.deliveryId}`);
    await this.deliveryService.deliver(job.data.deliveryId);
  }
}
