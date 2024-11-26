import {
  Controller,
  Post,
  Req,
  Inject,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request } from 'express';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';
import { AppException } from '../common/exceptions/app.exception';

@Controller('stripe')
export class StripeWebhookController {
  private logger = new Logger('StripeWebhook');

  constructor(
    private prisma: PrismaService,
    private stripe: StripeService,
    @Inject('BILLING_REDIS') private redis: Redis,
  ) {}

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(@Req() req: Request) {
    const sig = req.headers['stripe-signature'] as string;
    if (!sig) {
      throw new AppException('Missing signature', 'MISSING_SIG', HttpStatus.BAD_REQUEST);
    }

    let event;
    try {
      event = this.stripe.constructEvent((req as any).rawBody, sig);
    } catch {
      throw new AppException('Invalid signature', 'BAD_SIG', HttpStatus.BAD_REQUEST);
    }

    if (await this.isDuplicate(event.id)) {
      return { received: true, deduplicated: true };
    }

    await this.routeEvent(event);

    await this.prisma.processedStripeEvent.create({
      data: { id: event.id, eventType: event.type },
    });
    await this.redis.set(`stripe_evt:${event.id}`, '1', 'EX', 86400).catch(() => {});

    return { received: true };
  }

  private async isDuplicate(eventId: string): Promise<boolean> {
    const cached = await this.redis.get(`stripe_evt:${eventId}`).catch(() => null);
    if (cached) return true;

    const existing = await this.prisma.processedStripeEvent.findUnique({
      where: { id: eventId },
    });
    if (existing) {
      await this.redis.set(`stripe_evt:${eventId}`, '1', 'EX', 86400).catch(() => {});
      return true;
    }
    return false;
  }

  private async routeEvent(event: any) {
    switch (event.type) {
      case 'invoice.paid':
        return this.handleInvoicePaid(event.data.object);
      case 'invoice.payment_failed':
        return this.handlePaymentFailed(event.data.object);
      case 'customer.subscription.updated':
        return this.handleSubscriptionUpdated(event.data.object);
      case 'customer.subscription.deleted':
        return this.handleSubscriptionDeleted(event.data.object);
      default:
        this.logger.log(`Unhandled: ${event.type}`);
    }
  }

  private async handleInvoicePaid(invoice: any) {
    await this.withBypassRls(async (tx) => {
      const tenantId = await this.resolveTenantId(invoice.customer);
      const subId = await this.resolveSubscriptionId(invoice.subscription);

      await tx.invoice.upsert({
        where: { stripeInvoiceId: invoice.id },
        create: {
          tenantId,
          subscriptionId: subId,
          stripeInvoiceId: invoice.id,
          amount: invoice.amount_paid / 100,
          status: 'PAID',
          invoiceUrl: invoice.hosted_invoice_url ?? null,
          paidAt: invoice.status_transitions?.paid_at
            ? new Date(invoice.status_transitions.paid_at * 1000)
            : new Date(),
        },
        update: {
          status: 'PAID',
          paidAt: invoice.status_transitions?.paid_at
            ? new Date(invoice.status_transitions.paid_at * 1000)
            : new Date(),
          invoiceUrl: invoice.hosted_invoice_url ?? null,
        },
      });

      if (invoice.subscription && subId) {
        const stripeSub = invoice.lines?.data?.[0];
        if (stripeSub?.period) {
          await tx.subscription.update({
            where: { id: subId },
            data: {
              currentPeriodStart: new Date(stripeSub.period.start * 1000),
              currentPeriodEnd: new Date(stripeSub.period.end * 1000),
              status: 'ACTIVE',
            },
          });
        }
      }
    });
  }

  private async handlePaymentFailed(invoice: any) {
    if (!invoice.subscription) return;

    await this.withBypassRls(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { stripeSubscriptionId: invoice.subscription },
      });
      if (!sub) return;

      await tx.subscription.update({
        where: { id: sub.id },
        data: { status: 'PAST_DUE' },
      });

      const tenantId = await this.resolveTenantId(invoice.customer);
      await tx.invoice.upsert({
        where: { stripeInvoiceId: invoice.id },
        create: {
          tenantId,
          subscriptionId: sub.id,
          stripeInvoiceId: invoice.id,
          amount: invoice.amount_due / 100,
          status: 'OPEN',
          invoiceUrl: invoice.hosted_invoice_url ?? null,
        },
        update: { status: 'OPEN' },
      });
    });
  }

  private async handleSubscriptionUpdated(subscription: any) {
    await this.withBypassRls(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { stripeSubscriptionId: subscription.id },
      });
      if (!sub) return;

      await tx.subscription.update({
        where: { id: sub.id },
        data: {
          status: mapStripeStatus(subscription.status),
          currentPeriodStart: new Date(subscription.current_period_start * 1000),
          currentPeriodEnd: new Date(subscription.current_period_end * 1000),
          cancelAtPeriodEnd: subscription.cancel_at_period_end ?? false,
        },
      });
    });
  }

  private async handleSubscriptionDeleted(subscription: any) {
    await this.withBypassRls(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { stripeSubscriptionId: subscription.id },
      });
      if (!sub) return;

      await tx.subscription.update({
        where: { id: sub.id },
        data: { status: 'CANCELED' },
      });
    });
  }

  /**
   * Wraps queries in a transaction with RLS bypass for webhook processing.
   * Stripe webhooks arrive without tenant context, so we need admin-level access
   * to reach RLS-protected tables.
   */
  private async withBypassRls<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL app.bypass_rls = 'true'`;
      return fn(tx);
    });
  }

  private async resolveTenantId(stripeCustomerId: string): Promise<string> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { stripeCustomerId },
    });
    if (!tenant) throw new Error(`No tenant for customer ${stripeCustomerId}`);
    return tenant.id;
  }

  private async resolveSubscriptionId(stripeSubId: string | null): Promise<string | null> {
    if (!stripeSubId) return null;
    // subscription table is RLS-protected, use bypass
    return this.withBypassRls(async (tx) => {
      const sub = await tx.subscription.findUnique({
        where: { stripeSubscriptionId: stripeSubId },
      });
      return sub?.id ?? null;
    });
  }
}

function mapStripeStatus(s: string): 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'TRIALING' {
  const map: Record<string, 'ACTIVE' | 'PAST_DUE' | 'CANCELED' | 'TRIALING'> = {
    active: 'ACTIVE',
    past_due: 'PAST_DUE',
    canceled: 'CANCELED',
    trialing: 'TRIALING',
  };
  return map[s] ?? 'ACTIVE';
}
