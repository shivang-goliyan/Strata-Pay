import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { WebhookDeliveryService } from './webhook-delivery.service';

@Injectable()
export class WebhookEventsListener {
  constructor(private delivery: WebhookDeliveryService) {}

  @OnEvent('subscription.changed')
  async onSubscriptionChanged(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'subscription.updated', payload.data);
  }

  @OnEvent('plan.changed')
  async onPlanChanged(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'plan.changed', payload.data);
  }

  @OnEvent('team.member.added')
  async onMemberAdded(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'member.invited', payload.data);
  }

  @OnEvent('team.member.removed')
  async onMemberRemoved(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'member.removed', payload.data);
  }

  @OnEvent('invoice.paid')
  async onInvoicePaid(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'invoice.paid', payload.data);
  }

  @OnEvent('invoice.created')
  async onInvoiceCreated(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'invoice.created', payload.data);
  }

  @OnEvent('invoice.failed')
  async onInvoiceFailed(payload: { tenantId: string; data: Record<string, unknown> }) {
    await this.delivery.dispatchEvent(payload.tenantId, 'invoice.failed', payload.data);
  }
}
