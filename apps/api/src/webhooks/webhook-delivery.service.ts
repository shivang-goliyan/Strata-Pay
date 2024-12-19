import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHmac } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';

const RETRY_DELAYS = [60, 300, 1800]; // seconds
const MAX_ATTEMPTS = 3;

@Injectable()
export class WebhookDeliveryService {
  private logger = new Logger(WebhookDeliveryService.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('webhook-delivery') private queue: Queue,
  ) {}

  async dispatchEvent(tenantId: string, eventType: string, payload: Record<string, unknown>) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: {
        tenantId,
        isActive: true,
      },
    });

    const matching = endpoints.filter((ep) => {
      const events = ep.events as string[];
      return events.includes(eventType);
    });

    for (const endpoint of matching) {
      const delivery = await this.prisma.webhookDelivery.create({
        data: {
          endpointId: endpoint.id,
          event: eventType,
          payload: payload as any,
          status: 'PENDING',
        },
      });

      await this.queueDelivery(delivery.id);
    }
  }

  async queueDelivery(deliveryId: string) {
    await this.queue.add('deliver', { deliveryId }, {
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: false,
    });
  }

  async deliver(deliveryId: string) {
    const delivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });

    if (!delivery || !delivery.endpoint) {
      this.logger.warn(`Delivery ${deliveryId} not found or endpoint missing`);
      return;
    }

    const body = JSON.stringify({
      event: delivery.event,
      data: delivery.payload,
      deliveryId: delivery.id,
      timestamp: new Date().toISOString(),
    });

    const signature = createHmac('sha256', delivery.endpoint.secret)
      .update(body)
      .digest('hex');

    const attempt = delivery.attempts + 1;

    try {
      const res = await fetch(delivery.endpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-StrataPay-Signature': `sha256=${signature}`,
          'X-StrataPay-Event': delivery.event,
          'X-StrataPay-Delivery': delivery.id,
        },
        body,
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        await this.prisma.webhookDelivery.update({
          where: { id: deliveryId },
          data: {
            status: 'DELIVERED',
            httpStatus: res.status,
            attempts: attempt,
            lastAttemptAt: new Date(),
            response: null,
          },
        });
        return;
      }

      const responseText = await res.text().catch(() => '');
      await this.handleFailure(deliveryId, attempt, res.status, responseText);
    } catch (err) {
      await this.handleFailure(deliveryId, attempt, null, (err as Error).message);
    }
  }

  private async handleFailure(
    deliveryId: string,
    attempt: number,
    httpStatus: number | null,
    response: string,
  ) {
    if (attempt >= MAX_ATTEMPTS) {
      await this.prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: 'DEAD_LETTER',
          httpStatus,
          attempts: attempt,
          lastAttemptAt: new Date(),
          response: response.slice(0, 2000),
        },
      });
      this.logger.warn(`Delivery ${deliveryId} moved to dead letter after ${attempt} attempts`);
      return;
    }

    const delaySeconds = RETRY_DELAYS[attempt - 1] ?? 1800;
    const nextRetry = new Date(Date.now() + delaySeconds * 1000);

    await this.prisma.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        status: 'FAILED',
        httpStatus,
        attempts: attempt,
        lastAttemptAt: new Date(),
        nextRetryAt: nextRetry,
        response: response.slice(0, 2000),
      },
    });

    await this.queue.add('deliver', { deliveryId }, {
      delay: delaySeconds * 1000,
      attempts: 1,
      removeOnComplete: true,
    });
  }
}
