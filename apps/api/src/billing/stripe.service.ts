import { Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class StripeService {
  private stripe: Stripe;

  constructor(private config: AppConfigService) {
    this.stripe = new Stripe(config.stripeSecretKey);
  }

  async createCustomer(name: string, email: string, metadata?: Record<string, string>) {
    return this.stripe.customers.create({ name, email, metadata });
  }

  async createSubscription(customerId: string, priceId: string) {
    return this.stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: priceId }],
    });
  }

  /**
   * Swap the price on a subscription. We handle proration ourselves,
   * so proration_behavior is always 'none'.
   */
  async updateSubscriptionPrice(subscriptionId: string, newPriceId: string) {
    const sub = await this.stripe.subscriptions.retrieve(subscriptionId);
    const itemId = sub.items.data[0]?.id;
    if (!itemId) throw new Error('Subscription has no line items');

    return this.stripe.subscriptions.update(subscriptionId, {
      items: [{ id: itemId, price: newPriceId }],
      proration_behavior: 'none',
    });
  }

  async cancelSubscription(subscriptionId: string, atPeriodEnd = false) {
    if (atPeriodEnd) {
      return this.stripe.subscriptions.update(subscriptionId, {
        cancel_at_period_end: true,
      });
    }
    return this.stripe.subscriptions.cancel(subscriptionId);
  }

  async listInvoices(customerId: string, limit = 25) {
    const result = await this.stripe.invoices.list({ customer: customerId, limit });
    return result.data;
  }

  constructEvent(payload: Buffer, signature: string): Stripe.Event {
    return this.stripe.webhooks.constructEvent(
      payload,
      signature,
      this.config.stripeWebhookSecret,
    );
  }

  async attachPaymentMethod(customerId: string, paymentMethodId: string) {
    return this.stripe.paymentMethods.attach(paymentMethodId, { customer: customerId });
  }

  async detachPaymentMethod(paymentMethodId: string) {
    return this.stripe.paymentMethods.detach(paymentMethodId);
  }

  async setDefaultPaymentMethod(customerId: string, paymentMethodId: string) {
    return this.stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });
  }

  async listPaymentMethods(customerId: string) {
    const result = await this.stripe.paymentMethods.list({
      customer: customerId,
      type: 'card',
    });
    return result.data;
  }
}
